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
pub struct Task {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub daily_note: Option<String>,
    pub status: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateTaskDto {
    pub title: String,
    pub daily_note: Option<String>,
    pub priority: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTaskDto {
    pub title: Option<String>,
    pub daily_note: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route("/", get(list_tasks).post(create_task))
        .route("/:id", patch(update_task).delete(delete_task))
}

async fn list_tasks(State(pool): State<SqlitePool>) -> Result<Json<Vec<Task>>, StatusCode> {
    let rows = sqlx::query_as::<_, Task>(
        "SELECT id, workspace_id, title, daily_note, status, priority, due_date, due_time, created_at, updated_at
        FROM tasks
        WHERE deleted_at IS NULL
        ORDER BY created_at DESC"
    ).fetch_all(&pool).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(rows))
}

async fn create_task(
    State(pool): State<SqlitePool>,
    Json(payload): Json<CreateTaskDto>,
) -> Result<(StatusCode, Json<Task>), StatusCode> {
    let id = Uuid::now_v7().to_string();
    let now = Utc::now().to_rfc3339();
    let priority = payload.priority.unwrap_or_else(|| "medium".to_string());

    sqlx::query(
        "INSERT INTO tasks (id, workspace_id, title, daily_note, status, priority, due_date, due_time, created_at, updated_at) VALUES (?, 'default-personal', ?, ?, 'todo', ?, ?, ?, ?, ?)"
    )
    .bind(&id)
    .bind(&payload.title)
    .bind(&payload.daily_note)
    .bind(&priority)
    .bind(&payload.due_date)
    .bind(&payload.due_time)
    .bind(&now)
    .bind(&now)
    .execute(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let task = Task {
        id,
        workspace_id: "default-personal".to_string(),
        title: payload.title,
        daily_note: payload.daily_note,
        status: "todo".to_string(),
        priority,
        due_date: payload.due_date,
        due_time: payload.due_time,
        created_at: now.clone(),
        updated_at: now,
    };

    Ok((StatusCode::CREATED, Json(task)))
}

async fn update_task(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateTaskDto>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();

    let res = sqlx::query(
        "UPDATE tasks SET
            title = COALESCE(?, title),
            daily_note = COALESCE(?, daily_note),
            status = COALESCE(?, status),
            priority = COALESCE(?, priority),
            due_date = COALESCE(?, due_date),
            due_time = COALESCE(?, due_time),
            updated_at = ?
        WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(&payload.title)
    .bind(&payload.daily_note)
    .bind(&payload.status)
    .bind(&payload.priority)
    .bind(&payload.due_date)
    .bind(&payload.due_time)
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

async fn delete_task(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();

    sqlx::query("UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ?")
        .bind(&now)
        .bind(&now)
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::NO_CONTENT)
}
