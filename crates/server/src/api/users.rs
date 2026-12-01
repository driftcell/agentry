use axum::Json;
use axum::extract::{Path, State};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::AppState;

use super::common::{insert_web_audit, map_unique_violation};
use crate::auth::WebUser;
use crate::error::{AppError, Result};
use crate::seed::{hash_password, verify_password};

#[derive(Debug, Serialize, sqlx::FromRow)]
pub(super) struct UserRow {
    id: Uuid,
    username: String,
    display_name: String,
    role: String,
    created_at: DateTime<Utc>,
    key_count: i64,
}

#[derive(Debug, sqlx::FromRow)]
struct ManagedUser {
    id: Uuid,
    username: String,
    role: String,
    password_hash: String,
}

#[derive(Debug, Deserialize)]
pub(super) struct CreateUserInput {
    username: String,
    #[serde(default)]
    display_name: String,
    password: String,
    #[serde(default)]
    role: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(super) struct UpdateUserInput {
    username: String,
    #[serde(default)]
    display_name: String,
}

#[derive(Debug, Deserialize)]
pub(super) struct ChangePasswordInput {
    password: String,
    current_password: Option<String>,
}

fn validate_username(username: &str) -> Result<()> {
    if !(3..=64).contains(&username.len())
        || !username
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
    {
        return Err(AppError::bad_request(
            "INVALID_ARGUMENT",
            "username must be 3-64 letters, digits, dots, underscores or dashes",
        ));
    }
    Ok(())
}

async fn load_managed_user(state: &AppState, id: Uuid) -> Result<ManagedUser> {
    sqlx::query_as::<_, ManagedUser>(
        "SELECT id, username, role, password_hash FROM users WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::not_found("USER_NOT_FOUND", "user not found"))
}

fn require_user_edit_access(user: &WebUser, target: &ManagedUser) -> Result<()> {
    if user.id == target.id {
        return Ok(());
    }
    if !user.is_admin() {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "members can only edit their own user",
        ));
    }
    if target.role == "superadmin" && !user.can_platform() {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "only a superadmin can manage another superadmin",
        ));
    }
    Ok(())
}

async fn load_user_row(state: &AppState, id: Uuid) -> Result<UserRow> {
    sqlx::query_as::<_, UserRow>(
        r#"
        SELECT u.id, u.username, u.display_name, u.role, u.created_at,
               (SELECT count(*) FROM api_keys k WHERE k.user_id = u.id AND k.revoked_at IS NULL) AS key_count
        FROM users u WHERE u.id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::not_found("USER_NOT_FOUND", "user not found"))
}

pub(super) async fn list_users(
    user: WebUser,
    State(state): State<AppState>,
) -> Result<Json<Value>> {
    let users: Vec<UserRow> = if user.is_admin() {
        sqlx::query_as(
            r#"
            SELECT u.id, u.username, u.display_name, u.role, u.created_at,
                   (SELECT count(*) FROM api_keys k WHERE k.user_id = u.id AND k.revoked_at IS NULL) AS key_count
            FROM users u ORDER BY u.username
            "#,
        )
        .fetch_all(&state.db)
        .await?
    } else {
        sqlx::query_as(
            r#"
            SELECT u.id, u.username, u.display_name, u.role, u.created_at,
                   (SELECT count(*) FROM api_keys k WHERE k.user_id = u.id AND k.revoked_at IS NULL) AS key_count
            FROM users u WHERE u.id = $1
            "#,
        )
        .bind(user.id)
        .fetch_all(&state.db)
        .await?
    };
    Ok(Json(json!({"users": users})))
}

pub(super) async fn create_user(
    user: WebUser,
    State(state): State<AppState>,
    Json(input): Json<CreateUserInput>,
) -> Result<Json<Value>> {
    if !user.can_platform() {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "user management requires a superadmin",
        ));
    }
    let username = input.username.trim();
    validate_username(username)?;
    if input.password.len() < 8 {
        return Err(AppError::bad_request(
            "INVALID_ARGUMENT",
            "new user passwords must be at least 8 characters",
        ));
    }
    let role = input.role.unwrap_or_else(|| "member".into());
    if !matches!(role.as_str(), "superadmin" | "admin" | "member") {
        return Err(AppError::bad_request("INVALID_ARGUMENT", "unknown role"));
    }
    let hash = hash_password(&input.password)?;
    let id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO users (username, display_name, password_hash, role)
        VALUES ($1, $2, $3, $4)
        RETURNING id
        "#,
    )
    .bind(username)
    .bind(input.display_name.trim())
    .bind(hash)
    .bind(&role)
    .fetch_one(&state.db)
    .await
    .map_err(map_unique_violation("username already exists"))?;
    insert_web_audit(
        &state,
        None,
        None,
        &user,
        "create_user",
        json!({"user_id": id, "role": role}),
    )
    .await;
    Ok(Json(json!({
        "user": {"id": id, "username": username, "display_name": input.display_name, "role": role}
    })))
}

pub(super) async fn update_user(
    user: WebUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(input): Json<UpdateUserInput>,
) -> Result<Json<Value>> {
    let target = load_managed_user(&state, id).await?;
    require_user_edit_access(&user, &target)?;

    let username = input.username.trim();
    validate_username(username)?;
    sqlx::query(
        r#"
        UPDATE users
        SET username = $2, display_name = $3, updated_at = now()
        WHERE id = $1
        "#,
    )
    .bind(id)
    .bind(username)
    .bind(input.display_name.trim())
    .execute(&state.db)
    .await
    .map_err(map_unique_violation("username already exists"))?;

    let updated = load_user_row(&state, id).await?;
    insert_web_audit(
        &state,
        None,
        None,
        &user,
        "update_user",
        json!({"user_id": id, "username": username}),
    )
    .await;
    Ok(Json(json!({"user": updated})))
}

pub(super) async fn change_user_password(
    user: WebUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(input): Json<ChangePasswordInput>,
) -> Result<Json<Value>> {
    let target = load_managed_user(&state, id).await?;
    require_user_edit_access(&user, &target)?;

    let requires_current_password =
        user.id == target.id || (user.role == "admin" && target.role == "admin");
    if requires_current_password
        && !verify_password(
            input.current_password.as_deref().unwrap_or(""),
            &target.password_hash,
        )
    {
        return Err(AppError::bad_request(
            "INVALID_PASSWORD",
            "current password is incorrect",
        ));
    }
    if input.password.len() < 8 {
        return Err(AppError::bad_request(
            "INVALID_ARGUMENT",
            "new user passwords must be at least 8 characters",
        ));
    }

    let hash = hash_password(&input.password)?;
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(hash)
        .execute(&state.db)
        .await?;
    insert_web_audit(
        &state,
        None,
        None,
        &user,
        "change_user_password",
        json!({"user_id": id, "username": target.username}),
    )
    .await;
    Ok(Json(json!({"changed": true})))
}

pub(super) async fn delete_user(
    user: WebUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>> {
    let target = load_managed_user(&state, id).await?;
    if user.id == target.id {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "you cannot delete the current user",
        ));
    }
    if !user.is_admin() || (target.role == "superadmin" && !user.can_platform()) {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "you cannot delete this user",
        ));
    }
    if target.role == "superadmin" {
        let superadmins: i64 =
            sqlx::query_scalar("SELECT count(*) FROM users WHERE role = 'superadmin'")
                .fetch_one(&state.db)
                .await?;
        if superadmins <= 1 {
            return Err(AppError::conflict(
                "LAST_SUPERADMIN",
                "cannot delete the last superadmin",
            ));
        }
    }

    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(id)
        .execute(&state.db)
        .await?;
    insert_web_audit(
        &state,
        None,
        None,
        &user,
        "delete_user",
        json!({"user_id": id, "username": target.username}),
    )
    .await;
    Ok(Json(json!({
        "deleted": true,
        "user": {"id": id, "username": target.username}
    })))
}
