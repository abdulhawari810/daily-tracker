use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, patch},
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};
use uuid::Uuid;

#[derive(Debug, Serialize, FromRow)]
pub struct Schedule {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub description: Option<String>,
    pub category: String,
    pub location: Option<String>,
    pub event_date: String,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub is_all_day: i64,
    pub is_completed: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateScheduleDto {
    pub title: String,
    pub description: Option<String>,
    pub category: Option<String>,
    pub location: Option<String>,
    pub event_date: String,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub is_all_day: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateScheduleDto {
    pub title: Option<String>,
    pub description: Option<String>,
    pub category: Option<String>,
    pub location: Option<String>,
    pub event_date: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub is_all_day: Option<bool>,
    pub is_completed: Option<bool>,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route("/", get(list_schedules).post(create_schedule))
        .route("/:id", patch(update_schedule).delete(delete_schedule))
}

async fn list_schedules(State(pool): State<SqlitePool>) -> Result<Json<Vec<Schedule>>, StatusCode> {
    let rows = sqlx::query_as::<_, Schedule>(
        "SELECT id, workspace_id, title, description, category, location, event_date, start_time, end_time, is_all_day, is_completed, created_at, updated_at
         FROM schedules
         WHERE deleted_at IS NULL
         ORDER BY event_date ASC, COALESCE(start_time, '23:59') ASC, created_at DESC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(rows))
}

async fn create_schedule(
    State(pool): State<SqlitePool>,
    Json(payload): Json<CreateScheduleDto>,
) -> Result<(StatusCode, Json<Schedule>), StatusCode> {
    let id = Uuid::now_v7().to_string();
    let now = Utc::now().to_rfc3339();
    let category = payload.category.unwrap_or_else(|| "event".to_string());
    let is_all_day = if payload.is_all_day.unwrap_or(false) {
        1
    } else {
        0
    };

    sqlx::query(
        "INSERT INTO schedules (id, workspace_id, title, description, category, location, event_date, start_time, end_time, is_all_day, is_completed, created_at, updated_at)
         VALUES (?, 'default-personal', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)",
    )
    .bind(&id)
    .bind(&payload.title)
    .bind(&payload.description)
    .bind(&category)
    .bind(&payload.location)
    .bind(&payload.event_date)
    .bind(&payload.start_time)
    .bind(&payload.end_time)
    .bind(is_all_day)
    .bind(&now)
    .bind(&now)
    .execute(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let item = Schedule {
        id,
        workspace_id: "default-personal".to_string(),
        title: payload.title,
        description: payload.description,
        category,
        location: payload.location,
        event_date: payload.event_date,
        start_time: payload.start_time,
        end_time: payload.end_time,
        is_all_day,
        is_completed: 0,
        created_at: now.clone(),
        updated_at: now,
    };

    Ok((StatusCode::CREATED, Json(item)))
}

async fn update_schedule(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateScheduleDto>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();
    let is_all_day = payload.is_all_day.map(|v| if v { 1 } else { 0 });
    let is_completed = payload.is_completed.map(|v| if v { 1 } else { 0 });

    let res = sqlx::query(
        "UPDATE schedules SET
            title = COALESCE(?, title),
            description = COALESCE(?, description),
            category = COALESCE(?, category),
            location = COALESCE(?, location),
            event_date = COALESCE(?, event_date),
            start_time = COALESCE(?, start_time),
            end_time = COALESCE(?, end_time),
            is_all_day = COALESCE(?, is_all_day),
            is_completed = COALESCE(?, is_completed),
            updated_at = ?
         WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(&payload.title)
    .bind(&payload.description)
    .bind(&payload.category)
    .bind(&payload.location)
    .bind(&payload.event_date)
    .bind(&payload.start_time)
    .bind(&payload.end_time)
    .bind(is_all_day)
    .bind(is_completed)
    .bind(&now)
    .bind(&id)
    .execute(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    if res.rows_affected() == 0 {
        return Err(StatusCode::NOT_FOUND);
    }

    Ok(StatusCode::OK)
}

async fn delete_schedule(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();

    sqlx::query("UPDATE schedules SET deleted_at = ?, updated_at = ? WHERE id = ?")
        .bind(&now)
        .bind(&now)
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::NO_CONTENT)
}
