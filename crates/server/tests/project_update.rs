mod support;

use reqwest::Method;
use serde_json::{Value, json};
use support::TestApp;

async fn login_as(app: &TestApp, username: &str, password: &str) -> String {
    let response = app
        .http
        .post(format!("{}/api/auth/login", app.base_url))
        .json(&json!({"username": username, "password": password}))
        .send()
        .await
        .expect("login");
    assert_eq!(response.status(), 200);
    response
        .headers()
        .get(reqwest::header::SET_COOKIE)
        .expect("set-cookie")
        .to_str()
        .unwrap()
        .split(';')
        .next()
        .unwrap()
        .to_string()
}

async fn patch_project(app: &TestApp, cookie: &str, body: Value) -> (u16, Value) {
    let response = app
        .http
        .request(
            Method::PATCH,
            format!("{}/api/projects/edit-me", app.base_url),
        )
        .header(reqwest::header::COOKIE, cookie)
        .json(&body)
        .send()
        .await
        .expect("patch project");
    let status = response.status().as_u16();
    let body = response.json().await.unwrap_or(Value::Null);
    (status, body)
}

#[tokio::test]
async fn admins_can_edit_project_metadata_but_members_cannot() {
    let app = TestApp::start().await;
    let cookie = app.login().await;

    app.web(
        &cookie,
        Method::POST,
        "/api/projects",
        Some(json!({
            "slug": "edit-me",
            "name": "Before",
            "description": "Original description",
            "token_budget": 200000
        })),
    )
    .await;

    for (username, role) in [("edit-member", "member"), ("edit-admin", "admin")] {
        app.web(
            &cookie,
            Method::POST,
            "/api/users",
            Some(json!({
                "username": username,
                "password": "password123",
                "role": role
            })),
        )
        .await;
    }

    let member_cookie = login_as(&app, "edit-member", "password123").await;
    let (status, body) = patch_project(
        &app,
        &member_cookie,
        json!({"name": "Forbidden", "token_budget": 300000}),
    )
    .await;
    assert_eq!(status, 403);
    assert_eq!(body["error"]["code"], "FORBIDDEN");

    let admin_cookie = login_as(&app, "edit-admin", "password123").await;
    let updated = app
        .web(
            &admin_cookie,
            Method::PATCH,
            "/api/projects/edit-me",
            Some(json!({
                "name": "  After  ",
                "description": "  Updated description  ",
                "token_budget": 450000
            })),
        )
        .await;
    assert_eq!(updated["project"]["slug"], "edit-me");
    assert_eq!(updated["project"]["name"], "After");
    assert_eq!(updated["project"]["description"], "Updated description");
    assert_eq!(updated["project"]["token_budget"], 450000);

    let detail = app
        .web(&cookie, Method::GET, "/api/projects/edit-me", None)
        .await;
    assert_eq!(detail["project"]["name"], "After");
    assert_eq!(detail["project"]["token_budget"], 450000);

    let (status, body) = patch_project(
        &app,
        &admin_cookie,
        json!({"name": "After", "token_budget": 0}),
    )
    .await;
    assert_eq!(status, 400);
    assert_eq!(body["error"]["code"], "INVALID_ARGUMENT");

    let (status, body) = patch_project(
        &app,
        &admin_cookie,
        json!({"name": "   ", "token_budget": 450000}),
    )
    .await;
    assert_eq!(status, 400);
    assert_eq!(body["error"]["code"], "INVALID_ARGUMENT");

    let audit: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM audit_events WHERE action = 'update_project' AND project_id = $1",
    )
    .bind(uuid::Uuid::parse_str(updated["project"]["id"].as_str().unwrap()).unwrap())
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(audit, 1);

    app.cleanup().await;
}
