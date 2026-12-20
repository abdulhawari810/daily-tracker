//! Al-Qur'an: teks Arab + terjemahan Indonesia.
//!
//! Data diambil dari API publik (equran.id) hanya saat dibutuhkan, lalu
//! disimpan di SQLite lokal. Tidak ada audio dan tidak ada file yang
//! dibundle ke APK, jadi ukuran aplikasi tidak bertambah.

use std::time::Duration;

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
};
use chrono::Utc;
use serde::Serialize;
use serde_json::Value;
use sqlx::{FromRow, SqlitePool};

const API_BASE: &str = "https://equran.id/api/v2";

type ApiResult<T> = Result<T, (StatusCode, String)>;

#[derive(Debug, Serialize, FromRow, Clone)]
#[serde(rename_all = "camelCase")]
pub struct QuranSurah {
    pub number: i64,
    pub name_latin: String,
    pub name_arabic: Option<String>,
    pub meaning: Option<String>,
    pub revelation: Option<String>,
    pub verses: i64,
    pub updated_at: String,
}

#[derive(Debug, Serialize, FromRow, Clone)]
#[serde(rename_all = "camelCase")]
pub struct QuranAyah {
    pub surah: i64,
    pub ayah: i64,
    pub text_arabic: String,
    pub translation: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SurahDetail {
    pub surah: QuranSurah,
    pub ayahs: Vec<QuranAyah>,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route("/surahs", get(list_surahs))
        .route("/sync", post(sync_surahs))
        .route("/surahs/:number", get(get_surah))
        .route("/surahs/:number/fetch", post(fetch_surah))
}

fn internal(err: sqlx::Error) -> (StatusCode, String) {
    (StatusCode::INTERNAL_SERVER_ERROR, err.to_string())
}

fn api_client() -> Result<reqwest::Client, (StatusCode, String)> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
}

async fn load_surah(
    pool: &SqlitePool,
    number: i64,
) -> Result<Option<QuranSurah>, sqlx::Error> {
    sqlx::query_as::<_, QuranSurah>(
        "SELECT number, name_latin, name_arabic, meaning, revelation, verses, updated_at
         FROM quran_surahs WHERE number = ?",
    )
    .bind(number)
    .fetch_optional(pool)
    .await
}

async fn load_ayahs(pool: &SqlitePool, number: i64) -> Result<Vec<QuranAyah>, sqlx::Error> {
    sqlx::query_as::<_, QuranAyah>(
        "SELECT surah, ayah, text_arabic, translation
         FROM quran_ayahs WHERE surah = ? ORDER BY ayah",
    )
    .bind(number)
    .fetch_all(pool)
    .await
}

async fn upsert_surah(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    number: i64,
    name_latin: &str,
    name_arabic: Option<&str>,
    meaning: Option<&str>,
    revelation: Option<&str>,
    verses: i64,
    now: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO quran_surahs (number, name_latin, name_arabic, meaning, revelation, verses, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(number) DO UPDATE SET
            name_latin = excluded.name_latin,
            name_arabic = excluded.name_arabic,
            meaning = excluded.meaning,
            revelation = excluded.revelation,
            verses = excluded.verses,
            updated_at = excluded.updated_at",
    )
    .bind(number)
    .bind(name_latin)
    .bind(name_arabic)
    .bind(meaning)
    .bind(revelation)
    .bind(verses)
    .bind(now)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

async fn list_surahs(State(pool): State<SqlitePool>) -> ApiResult<Json<Vec<QuranSurah>>> {
    let rows = sqlx::query_as::<_, QuranSurah>(
        "SELECT number, name_latin, name_arabic, meaning, revelation, verses, updated_at
         FROM quran_surahs ORDER BY number",
    )
    .fetch_all(&pool)
    .await
    .map_err(internal)?;
    Ok(Json(rows))
}

async fn get_surah(
    State(pool): State<SqlitePool>,
    Path(number): Path<i64>,
) -> ApiResult<Json<SurahDetail>> {
    let surah = load_surah(&pool, number).await.map_err(internal)?.ok_or((
        StatusCode::NOT_FOUND,
        "Surah belum tersimpan.".to_string(),
    ))?;
    let ayahs = load_ayahs(&pool, number).await.map_err(internal)?;
    Ok(Json(SurahDetail { surah, ayahs }))
}

/// Ambil daftar 114 surah dari API lalu simpan ke database.
async fn sync_surahs(State(pool): State<SqlitePool>) -> ApiResult<Json<Vec<QuranSurah>>> {
    let client = api_client()?;
    let response = client
        .get(format!("{API_BASE}/surat"))
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Gagal menghubungi API Qur'an: {e}"),
            )
        })?;

    if !response.status().is_success() {
        return Err((
            StatusCode::BAD_GATEWAY,
            format!("API Qur'an mengembalikan {}", response.status()),
        ));
    }

    let json: Value = response.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respons API tidak valid: {e}"),
        )
    })?;

    let list = json["data"].as_array().cloned().unwrap_or_default();
    if list.is_empty() {
        return Err((
            StatusCode::BAD_GATEWAY,
            "API tidak mengembalikan daftar surah.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let mut tx = pool.begin().await.map_err(internal)?;
    for item in &list {
        let Some(number) = item["nomor"].as_i64() else {
            continue;
        };
        upsert_surah(
            &mut tx,
            number,
            item["namaLatin"].as_str().unwrap_or(""),
            item["nama"].as_str(),
            item["arti"].as_str(),
            item["tempatTurun"].as_str(),
            item["jumlahAyat"].as_i64().unwrap_or(0),
            &now,
        )
        .await
        .map_err(internal)?;
    }
    tx.commit().await.map_err(internal)?;

    let rows = sqlx::query_as::<_, QuranSurah>(
        "SELECT number, name_latin, name_arabic, meaning, revelation, verses, updated_at
         FROM quran_surahs ORDER BY number",
    )
    .fetch_all(&pool)
    .await
    .map_err(internal)?;

    Ok(Json(rows))
}

/// Ambil satu surah (ayat + terjemahan) dari API bila belum tersimpan.
async fn fetch_surah(
    State(pool): State<SqlitePool>,
    Path(number): Path<i64>,
) -> ApiResult<Json<SurahDetail>> {
    // Sudah tersimpan lengkap? Kembalikan tanpa memanggil API.
    if let Some(surah) = load_surah(&pool, number).await.map_err(internal)? {
        let ayahs = load_ayahs(&pool, number).await.map_err(internal)?;
        if !ayahs.is_empty() {
            return Ok(Json(SurahDetail { surah, ayahs }));
        }
    }

    let client = api_client()?;
    let response = client
        .get(format!("{API_BASE}/surat/{number}"))
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Gagal menghubungi API Qur'an: {e}"),
            )
        })?;

    if !response.status().is_success() {
        return Err((
            StatusCode::BAD_GATEWAY,
            format!("API Qur'an mengembalikan {}", response.status()),
        ));
    }

    let json: Value = response.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respons API tidak valid: {e}"),
        )
    })?;
    let data = &json["data"];
    if data.is_null() {
        return Err((
            StatusCode::BAD_GATEWAY,
            "API tidak mengembalikan data surah.".to_string(),
        ));
    }

    let ayah_list = data["ayat"].as_array().cloned().unwrap_or_default();
    if ayah_list.is_empty() {
        return Err((
            StatusCode::BAD_GATEWAY,
            "API tidak mengembalikan ayat surah.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let mut tx = pool.begin().await.map_err(internal)?;
    upsert_surah(
        &mut tx,
        number,
        data["namaLatin"].as_str().unwrap_or(""),
        data["nama"].as_str(),
        data["arti"].as_str(),
        data["tempatTurun"].as_str(),
        data["jumlahAyat"].as_i64().unwrap_or(ayah_list.len() as i64),
        &now,
    )
    .await
    .map_err(internal)?;

    sqlx::query("DELETE FROM quran_ayahs WHERE surah = ?")
        .bind(number)
        .execute(&mut *tx)
        .await
        .map_err(internal)?;

    for ayah in &ayah_list {
        let ayah_number = ayah["nomorAyat"].as_i64().unwrap_or(0);
        let arabic = ayah["teksArab"].as_str().unwrap_or("");
        let translation = ayah["teksIndonesia"].as_str().unwrap_or("");
        if ayah_number <= 0 || arabic.is_empty() {
            continue;
        }
        sqlx::query(
            "INSERT INTO quran_ayahs (surah, ayah, text_arabic, translation)
             VALUES (?, ?, ?, ?)",
        )
        .bind(number)
        .bind(ayah_number)
        .bind(arabic)
        .bind(translation)
        .execute(&mut *tx)
        .await
        .map_err(internal)?;
    }
    tx.commit().await.map_err(internal)?;

    let surah = load_surah(&pool, number).await.map_err(internal)?.ok_or((
        StatusCode::INTERNAL_SERVER_ERROR,
        "Gagal menyimpan surah.".to_string(),
    ))?;
    let ayahs = load_ayahs(&pool, number).await.map_err(internal)?;
    Ok(Json(SurahDetail { surah, ayahs }))
}
