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
pub struct FinanceAccount {
    pub id: String,
    pub workspace_id: String,
    pub name: String,
    pub institution: String,
    pub account_type: String,
    pub account_number: Option<String>,
    pub balance: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateAccountDto {
    pub name: String,
    pub institution: String,
    pub account_type: Option<String>,
    pub account_number: Option<String>,
    pub balance: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateAccountDto {
    pub name: Option<String>,
    pub institution: Option<String>,
    pub account_type: Option<String>,
    pub account_number: Option<String>,
    pub balance: Option<i64>,
}

#[derive(Debug, Serialize, FromRow)]
pub struct FinanceTransaction {
    pub id: String,
    pub workspace_id: String,
    pub account_id: String,
    pub target_account_id: Option<String>,
    pub tx_type: String,
    pub category: String,
    pub title: String,
    pub amount: i64,
    pub tx_date: String,
    pub note: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateTransactionDto {
    pub account_id: String,
    pub target_account_id: Option<String>,
    pub tx_type: String,
    pub category: String,
    pub title: String,
    pub amount: i64,
    pub tx_date: String,
    pub note: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTransactionDto {
    pub account_id: Option<String>,
    pub target_account_id: Option<String>,
    pub tx_type: Option<String>,
    pub category: Option<String>,
    pub title: Option<String>,
    pub amount: Option<i64>,
    pub tx_date: Option<String>,
    pub note: Option<String>,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route("/accounts", get(list_accounts).post(create_account))
        .route(
            "/accounts/:id",
            patch(update_account).delete(delete_account),
        )
        .route(
            "/transactions",
            get(list_transactions).post(create_transaction),
        )
        .route(
            "/transactions/:id",
            patch(update_transaction).delete(delete_transaction),
        )
}

async fn list_accounts(
    State(pool): State<SqlitePool>,
) -> Result<Json<Vec<FinanceAccount>>, StatusCode> {
    let rows = sqlx::query_as::<_, FinanceAccount>(
        "SELECT id, workspace_id, name, institution, account_type, account_number, balance, created_at, updated_at
         FROM finance_accounts
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(rows))
}

async fn create_account(
    State(pool): State<SqlitePool>,
    Json(payload): Json<CreateAccountDto>,
) -> Result<(StatusCode, Json<FinanceAccount>), StatusCode> {
    let id = Uuid::now_v7().to_string();
    let now = Utc::now().to_rfc3339();
    let account_type = payload.account_type.unwrap_or_else(|| "bank".to_string());
    let balance = payload.balance.unwrap_or(0);

    sqlx::query(
        "INSERT INTO finance_accounts (id, workspace_id, name, institution, account_type, account_number, balance, created_at, updated_at)
         VALUES (?, 'default-personal', ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&payload.name)
    .bind(&payload.institution)
    .bind(&account_type)
    .bind(&payload.account_number)
    .bind(balance)
    .bind(&now)
    .bind(&now)
    .execute(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let item = FinanceAccount {
        id,
        workspace_id: "default-personal".to_string(),
        name: payload.name,
        institution: payload.institution,
        account_type,
        account_number: payload.account_number,
        balance,
        created_at: now.clone(),
        updated_at: now,
    };

    Ok((StatusCode::CREATED, Json(item)))
}

async fn update_account(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateAccountDto>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();

    let res = sqlx::query(
        "UPDATE finance_accounts SET
            name = COALESCE(?, name),
            institution = COALESCE(?, institution),
            account_type = COALESCE(?, account_type),
            account_number = COALESCE(?, account_number),
            balance = COALESCE(?, balance),
            updated_at = ?
         WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(&payload.name)
    .bind(&payload.institution)
    .bind(&payload.account_type)
    .bind(&payload.account_number)
    .bind(payload.balance)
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

async fn delete_account(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();

    sqlx::query("UPDATE finance_accounts SET deleted_at = ?, updated_at = ? WHERE id = ?")
        .bind(&now)
        .bind(&now)
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::NO_CONTENT)
}

async fn apply_balance_effect(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    tx_type: &str,
    account_id: &str,
    target_account_id: Option<&str>,
    amount: i64,
    sign: i64,
    now: &str,
) -> Result<(), sqlx::Error> {
    let delta = amount * sign;
    match tx_type {
        "income" => {
            sqlx::query(
                "UPDATE finance_accounts SET balance = balance + ?, updated_at = ? WHERE id = ?",
            )
            .bind(delta)
            .bind(now)
            .bind(account_id)
            .execute(&mut **tx)
            .await?;
        }
        "expense" => {
            sqlx::query(
                "UPDATE finance_accounts SET balance = balance - ?, updated_at = ? WHERE id = ?",
            )
            .bind(delta)
            .bind(now)
            .bind(account_id)
            .execute(&mut **tx)
            .await?;
        }
        "transfer" => {
            sqlx::query(
                "UPDATE finance_accounts SET balance = balance - ?, updated_at = ? WHERE id = ?",
            )
            .bind(delta)
            .bind(now)
            .bind(account_id)
            .execute(&mut **tx)
            .await?;
            if let Some(target_id) = target_account_id {
                sqlx::query("UPDATE finance_accounts SET balance = balance + ?, updated_at = ? WHERE id = ?")
                    .bind(delta)
                    .bind(now)
                    .bind(target_id)
                    .execute(&mut **tx)
                    .await?;
            }
        }
        _ => {}
    }
    Ok(())
}

async fn list_transactions(
    State(pool): State<SqlitePool>,
) -> Result<Json<Vec<FinanceTransaction>>, StatusCode> {
    let rows = sqlx::query_as::<_, FinanceTransaction>(
        "SELECT id, workspace_id, account_id, target_account_id, tx_type, category, title, amount, tx_date, note, created_at, updated_at
         FROM finance_transactions
         WHERE deleted_at IS NULL
         ORDER BY tx_date DESC, created_at DESC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(rows))
}

async fn create_transaction(
    State(pool): State<SqlitePool>,
    Json(payload): Json<CreateTransactionDto>,
) -> Result<(StatusCode, Json<FinanceTransaction>), StatusCode> {
    if payload.amount <= 0 {
        return Err(StatusCode::BAD_REQUEST);
    }

    let id = Uuid::now_v7().to_string();
    let now = Utc::now().to_rfc3339();

    let mut tx = pool
        .begin()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    sqlx::query(
        "INSERT INTO finance_transactions (id, workspace_id, account_id, target_account_id, tx_type, category, title, amount, tx_date, note, created_at, updated_at)
         VALUES (?, 'default-personal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&payload.account_id)
    .bind(&payload.target_account_id)
    .bind(&payload.tx_type)
    .bind(&payload.category)
    .bind(&payload.title)
    .bind(payload.amount)
    .bind(&payload.tx_date)
    .bind(&payload.note)
    .bind(&now)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    apply_balance_effect(
        &mut tx,
        &payload.tx_type,
        &payload.account_id,
        payload.target_account_id.as_deref(),
        payload.amount,
        1,
        &now,
    )
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    tx.commit()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let item = FinanceTransaction {
        id,
        workspace_id: "default-personal".to_string(),
        account_id: payload.account_id,
        target_account_id: payload.target_account_id,
        tx_type: payload.tx_type,
        category: payload.category,
        title: payload.title,
        amount: payload.amount,
        tx_date: payload.tx_date,
        note: payload.note,
        created_at: now.clone(),
        updated_at: now,
    };

    Ok((StatusCode::CREATED, Json(item)))
}

async fn update_transaction(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateTransactionDto>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();
    let mut tx = pool
        .begin()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let existing = sqlx::query_as::<_, FinanceTransaction>(
        "SELECT id, workspace_id, account_id, target_account_id, tx_type, category, title, amount, tx_date, note, created_at, updated_at
         FROM finance_transactions
         WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(&id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(old) = existing else {
        return Err(StatusCode::NOT_FOUND);
    };

    apply_balance_effect(
        &mut tx,
        &old.tx_type,
        &old.account_id,
        old.target_account_id.as_deref(),
        old.amount,
        -1,
        &now,
    )
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let new_account_id = payload.account_id.unwrap_or(old.account_id);
    let new_target_account_id = if payload.target_account_id.is_some() {
        payload.target_account_id
    } else {
        old.target_account_id
    };
    let new_tx_type = payload.tx_type.unwrap_or(old.tx_type);
    let new_category = payload.category.unwrap_or(old.category);
    let new_title = payload.title.unwrap_or(old.title);
    let new_amount = payload.amount.unwrap_or(old.amount);
    let new_tx_date = payload.tx_date.unwrap_or(old.tx_date);
    let new_note = if payload.note.is_some() {
        payload.note
    } else {
        old.note
    };

    sqlx::query(
        "UPDATE finance_transactions SET
            account_id = ?,
            target_account_id = ?,
            tx_type = ?,
            category = ?,
            title = ?,
            amount = ?,
            tx_date = ?,
            note = ?,
            updated_at = ?
         WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(&new_account_id)
    .bind(&new_target_account_id)
    .bind(&new_tx_type)
    .bind(&new_category)
    .bind(&new_title)
    .bind(new_amount)
    .bind(&new_tx_date)
    .bind(&new_note)
    .bind(&now)
    .bind(&id)
    .execute(&mut *tx)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    apply_balance_effect(
        &mut tx,
        &new_tx_type,
        &new_account_id,
        new_target_account_id.as_deref(),
        new_amount,
        1,
        &now,
    )
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    tx.commit()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::OK)
}

async fn delete_transaction(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    let now = Utc::now().to_rfc3339();
    let mut tx = pool
        .begin()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let existing = sqlx::query_as::<_, FinanceTransaction>(
        "SELECT id, workspace_id, account_id, target_account_id, tx_type, category, title, amount, tx_date, note, created_at, updated_at
         FROM finance_transactions
         WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(&id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    if let Some(old) = existing {
        apply_balance_effect(
            &mut tx,
            &old.tx_type,
            &old.account_id,
            old.target_account_id.as_deref(),
            old.amount,
            -1,
            &now,
        )
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

        sqlx::query("UPDATE finance_transactions SET deleted_at = ?, updated_at = ? WHERE id = ?")
            .bind(&now)
            .bind(&now)
            .bind(&id)
            .execute(&mut *tx)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }

    tx.commit()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::NO_CONTENT)
}
