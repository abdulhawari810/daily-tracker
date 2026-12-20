//! Parser nama file anime.
//!
//! Contoh yang didukung:
//! - `Naruto S2 E05.mp4` -> Naruto, season 2, episode 5
//! - `One Piece - 1071.mkv` -> One Piece, season 1, episode 1071
//! - `[SubIndo] Jujutsu Kaisen Season 2 Episode 12.mp4` -> Jujutsu Kaisen, season 2, episode 12
//!
//! Nama yang tidak bisa dikenali dikembalikan sebagai `Unsorted`
//! (fungsi ini tidak pernah panic).

use serde::{Deserialize, Serialize};

pub const UNSORTED: &str = "Unsorted";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ParsedAnimeFile {
    pub anime_title: String,
    pub season: i64,
    pub episode: Option<i64>,
}

impl ParsedAnimeFile {
    fn unsorted() -> Self {
        Self {
            anime_title: UNSORTED.to_string(),
            season: 1,
            episode: None,
        }
    }
}

/// Tebak jenis file dari ekstensi: video, image, audio, atau document.
pub fn infer_file_type(file_name: &str) -> &'static str {
    let ext = file_name
        .rsplit_once('.')
        .map(|(_, ext)| ext.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "bmp" | "avif" | "heic" | "tiff" => "image",
        "mp4" | "mkv" | "avi" | "mov" | "webm" | "m4v" | "ts" | "flv" | "wmv" | "mpg"
        | "mpeg" | "ogv" => "video",
        "mp3" | "m4a" | "flac" | "opus" | "ogg" | "wav" | "aac" => "audio",
        _ => "document",
    }
}

/// Baca nama file dan isi judul, season, dan episode.
///
/// Kalau judul dan episode tidak bisa ditentukan, hasilnya `Unsorted`.
pub fn parse_anime_filename(file_name: &str) -> ParsedAnimeFile {
    let stem = strip_extension(file_name.trim());
    let without_groups = strip_bracket_groups(stem);
    let normalized = normalize_separators(&without_groups);
    let tokens: Vec<&str> = normalized.split_whitespace().collect();
    if tokens.is_empty() {
        return ParsedAnimeFile::unsorted();
    }

    let mut season: Option<i64> = None;
    let mut episode: Option<i64> = None;
    let mut title_end = tokens.len();

    let mut i = 0;
    while i < tokens.len() {
        match classify(tokens[i]) {
            Marker::SeasonEpisode(s, e) => {
                season = Some(s);
                episode = Some(e);
                title_end = title_end.min(i);
                break;
            }
            Marker::Season(s) => {
                season = Some(s);
                title_end = title_end.min(i);
            }
            Marker::Episode(e) => {
                episode = Some(e);
                title_end = title_end.min(i);
                break;
            }
            Marker::SeasonWord => {
                if let Some(n) = tokens.get(i + 1).and_then(|t| leading_number(t)) {
                    season = Some(n);
                    title_end = title_end.min(i);
                    i += 1;
                }
            }
            Marker::EpisodeWord => {
                if let Some(n) = tokens.get(i + 1).and_then(|t| leading_number(t)) {
                    episode = Some(n);
                    title_end = title_end.min(i);
                    break;
                }
            }
            Marker::None => {}
        }
        i += 1;
    }

    // Format "Judul - 1071" atau "Judul 12 1080p": angka terakhir yang berdiri
    // sendiri dianggap episode, selama bukan tahun rilis.
    if episode.is_none() {
        for (idx, token) in tokens.iter().enumerate().rev() {
            let t = clean_token(token);
            if t.is_empty() || is_technical_tag(t) {
                continue;
            }
            if let Some(n) = as_number(t)
                && !is_likely_year(n, t)
            {
                episode = Some(n);
                title_end = title_end.min(idx);
            }
            break;
        }
    }

    let title = clean_title(&tokens[..title_end]);
    match episode {
        Some(ep) if !title.is_empty() => ParsedAnimeFile {
            anime_title: title,
            season: season.unwrap_or(1),
            episode: Some(ep),
        },
        _ => ParsedAnimeFile::unsorted(),
    }
}

/* ==================== Langkah persiapan ==================== */

/// Buang ekstensi media di akhir nama (`Naruto.mkv` -> `Naruto`).
fn strip_extension(name: &str) -> &str {
    match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && is_known_extension(ext) => stem,
        _ => name,
    }
}

fn is_known_extension(ext: &str) -> bool {
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "mp4"
            | "mkv"
            | "avi"
            | "mov"
            | "webm"
            | "m4v"
            | "ts"
            | "flv"
            | "wmv"
            | "mpg"
            | "mpeg"
            | "ogv"
            | "jpg"
            | "jpeg"
            | "png"
            | "gif"
            | "webp"
            | "bmp"
            | "avif"
            | "heic"
            | "tiff"
    )
}

/// Buang isi `[...]`, `(...)`, dan `{...}` seperti `[SubIndo]` atau `[1080p]`.
fn strip_bracket_groups(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut depth = 0usize;
    for ch in name.chars() {
        match ch {
            '[' | '(' | '{' => depth += 1,
            ']' | ')' | '}' => depth = depth.saturating_sub(1),
            _ if depth == 0 => out.push(ch),
            _ => {}
        }
    }
    out
}

/// `_` selalu jadi spasi; titik jadi spasi hanya kalau nama tidak punya spasi
/// (`Oshi.no.Ko.S02E05`), agar `Dr. Stone` tetap utuh.
fn normalize_separators(name: &str) -> String {
    let replaced = name.replace('_', " ");
    if replaced.split_whitespace().count() <= 1 {
        replaced.replace('.', " ")
    } else {
        replaced
    }
}

/* ==================== Deteksi penanda ==================== */

enum Marker {
    None,
    SeasonWord,
    EpisodeWord,
    Season(i64),
    Episode(i64),
    SeasonEpisode(i64, i64),
}

fn classify(token: &str) -> Marker {
    let t = clean_token(token).to_ascii_lowercase();
    if t.is_empty() {
        return Marker::None;
    }
    if t == "season" {
        return Marker::SeasonWord;
    }
    if matches!(t.as_str(), "episode" | "ep" | "eps") {
        return Marker::EpisodeWord;
    }

    if let Some(rest) = t.strip_prefix('s') {
        if let Some((season_part, episode_part)) = rest.split_once('e')
            && let (Some(s), Some(e)) = (leading_number(season_part), leading_number(episode_part))
        {
            return Marker::SeasonEpisode(s, e);
        }
        if let Some(s) = leading_number(rest) {
            return Marker::Season(s);
        }
    }
    if let Some(rest) = t.strip_prefix("ep")
        && let Some(e) = leading_number(rest)
    {
        return Marker::Episode(e);
    }
    if let Some(rest) = t.strip_prefix('e')
        && let Some(e) = leading_number(rest)
    {
        return Marker::Episode(e);
    }
    Marker::None
}

/// "05v2" / "05end" -> 5.
fn leading_number(s: &str) -> Option<i64> {
    let digits: String = s.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    digits.parse().ok()
}

fn as_number(token: &str) -> Option<i64> {
    if !token.is_empty() && token.chars().all(|c| c.is_ascii_digit()) {
        token.parse().ok()
    } else {
        None
    }
}

/// Angka 4 digit di rentang tahun rilis bukan nomor episode.
fn is_likely_year(n: i64, token: &str) -> bool {
    token.len() == 4 && (1900..=2099).contains(&n)
}

fn clean_token(token: &str) -> &str {
    token.trim_matches(|c: char| !c.is_alphanumeric())
}

fn is_technical_tag(token: &str) -> bool {
    let t = token.to_ascii_lowercase();
    const TAGS: &[&str] = &[
        "end",
        "final",
        "batch",
        "uncensored",
        "hdr",
        "sdr",
        "10bit",
        "8bit",
        "hevc",
        "avc",
        "x264",
        "x265",
        "h264",
        "h265",
        "aac",
        "ac3",
        "flac",
        "opus",
        "mp3",
        "ddp",
        "webdl",
        "webrip",
        "web",
        "bluray",
        "bdrip",
        "bd",
        "hdtv",
        "dvd",
        "dvdrip",
        "raw",
        "repack",
        "proper",
        "multi",
        "dual",
        "subs",
        "sub",
        "subindo",
    ];
    if TAGS.contains(&t.as_str()) {
        return true;
    }
    if let Some(rest) = t.strip_suffix('p')
        && !rest.is_empty()
        && rest.chars().all(|c| c.is_ascii_digit())
    {
        return true;
    }
    if matches!(t.as_str(), "4k" | "8k" | "2k") {
        return true;
    }
    if let Some(rest) = t.strip_prefix('v')
        && !rest.is_empty()
        && rest.chars().all(|c| c.is_ascii_digit())
    {
        return true;
    }
    false
}

/* ==================== Judul ==================== */

fn clean_title(tokens: &[&str]) -> String {
    let kept: Vec<&str> = tokens
        .iter()
        .copied()
        .filter(|token| {
            let t = clean_token(token).to_ascii_lowercase();
            !t.is_empty() && !is_title_noise(&t)
        })
        .collect();
    kept.join(" ").trim().to_string()
}

/// Hanya buang tag teknis yang jelas; kata judul biasa tetap dipertahankan.
fn is_title_noise(token: &str) -> bool {
    if let Some(rest) = token.strip_suffix('p')
        && !rest.is_empty()
        && rest.chars().all(|c| c.is_ascii_digit())
    {
        return true;
    }
    matches!(
        token,
        "x264"
            | "x265"
            | "h264"
            | "h265"
            | "hevc"
            | "avc"
            | "10bit"
            | "8bit"
            | "aac"
            | "flac"
            | "opus"
            | "web-dl"
            | "webdl"
            | "webrip"
            | "bluray"
            | "bdrip"
            | "hdtv"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(name: &str) -> (String, i64, Option<i64>) {
        let parsed = parse_anime_filename(name);
        (parsed.anime_title, parsed.season, parsed.episode)
    }

    #[test]
    fn parses_s_and_e_separated() {
        assert_eq!(parse("Naruto S2 E05.mp4"), ("Naruto".into(), 2, Some(5)));
    }

    #[test]
    fn parses_dash_absolute_number() {
        assert_eq!(
            parse("One Piece - 1071.mkv"),
            ("One Piece".into(), 1, Some(1071))
        );
    }

    #[test]
    fn parses_season_and_episode_words() {
        assert_eq!(
            parse("[SubIndo] Jujutsu Kaisen Season 2 Episode 12.mp4"),
            ("Jujutsu Kaisen".into(), 2, Some(12))
        );
    }

    #[test]
    fn parses_compact_release_name() {
        assert_eq!(
            parse("Oshi.no.Ko.S02E05.1080p.WEB-DL.x264.mkv"),
            ("Oshi no Ko".into(), 2, Some(5))
        );
    }

    #[test]
    fn parses_episode_word_only() {
        assert_eq!(
            parse("One Piece Episode 1071.mkv"),
            ("One Piece".into(), 1, Some(1071))
        );
    }

    #[test]
    fn parses_group_tags_and_dash_number() {
        assert_eq!(
            parse("[Erai-raws] Sousou no Frieren - 01 [1080p][Multiple Subtitle].mkv"),
            ("Sousou no Frieren".into(), 1, Some(1))
        );
    }

    #[test]
    fn parses_underscore_separators() {
        assert_eq!(
            parse("Sousou_no_Frieren_-_01.mkv"),
            ("Sousou no Frieren".into(), 1, Some(1))
        );
    }

    #[test]
    fn parses_variant_without_spaces() {
        assert_eq!(
            parse("One_Piece_S01E1071.mkv"),
            ("One Piece".into(), 1, Some(1071))
        );
    }

    #[test]
    fn parses_specials_season_zero() {
        assert_eq!(parse("Naruto S0 E01.mp4"), ("Naruto".into(), 0, Some(1)));
    }

    #[test]
    fn keeps_title_with_number_inside() {
        assert_eq!(
            parse("86 Eighty Six S1 E01.mkv"),
            ("86 Eighty Six".into(), 1, Some(1))
        );
    }

    #[test]
    fn unsorted_when_no_episode() {
        assert_eq!(parse("random_video.mp4"), (UNSORTED.into(), 1, None));
        assert_eq!(parse("Naruto"), (UNSORTED.into(), 1, None));
    }

    #[test]
    fn does_not_mistake_resolution_for_episode() {
        assert_eq!(parse("Naruto 1080p.mp4"), (UNSORTED.into(), 1, None));
    }

    #[test]
    fn does_not_mistake_year_for_episode() {
        assert_eq!(
            parse("Some Anime Movie 2023 1080p.mkv"),
            (UNSORTED.into(), 1, None)
        );
    }

    #[test]
    fn handles_empty_and_weird_names_without_panic() {
        assert_eq!(parse(""), (UNSORTED.into(), 1, None));
        assert_eq!(parse("   .mp4"), (UNSORTED.into(), 1, None));
        assert_eq!(parse("🎬🎬🎬.mp4"), (UNSORTED.into(), 1, None));
        assert_eq!(parse("S2E05.mp4"), (UNSORTED.into(), 1, None));
    }

    #[test]
    fn infers_file_type_from_extension() {
        assert_eq!(infer_file_type("cover.jpg"), "image");
        assert_eq!(infer_file_type("Naruto S2 E05.MP4"), "video");
        assert_eq!(infer_file_type("opening.flac"), "audio");
        assert_eq!(infer_file_type("no-extension"), "document");
    }
}
