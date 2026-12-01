mod support;

use reqwest::Method;
use serde_json::{Value, json};
use support::TestApp;

async fn request(
    app: &TestApp,
    cookie: Option<&str>,
    method: Method,
    path: &str,
    body: Option<Value>,
) -> (u16, Value) {
    let mut request = app
        .http
        .request(method, format!("{}{}", app.base_url, path));
    if let Some(cookie) = cookie {
        request = request.header(reqwest::header::COOKIE, cookie);
    }
    if let Some(body) = body {
        request = request.json(&body);
    }
    let response = request.send().await.expect("request");
    let status = response.status().as_u16();
    let value = response.json().await.unwrap_or(Value::Null);
    (status, value)
}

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

#[tokio::test]
async fn members_edit_only_themselves_and_admins_manage_other_users() {
    let app = TestApp::start().await;
    let root_cookie = app.login().await;
    let root_id = app
        .web(&root_cookie, Method::GET, "/api/auth/me", None)
        .await["user"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let member = app
        .web(
            &root_cookie,
            Method::POST,
            "/api/users",
            Some(json!({
                "username": "self-member",
                "display_name": "Member",
                "password": "password123",
                "role": "member"
            })),
        )
        .await["user"]
        .clone();
    let member_id = member["id"].as_str().unwrap();
    let admin_id = app
        .web(
            &root_cookie,
            Method::POST,
            "/api/users",
            Some(json!({
                "username": "user-admin",
                "password": "password123",
                "role": "admin"
            })),
        )
        .await["user"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let member_cookie = login_as(&app, "self-member", "password123").await;
    let member_list = app
        .web(&member_cookie, Method::GET, "/api/users", None)
        .await;
    assert_eq!(member_list["users"].as_array().unwrap().len(), 1);
    assert_eq!(member_list["users"][0]["id"], member_id);

    let updated = app
        .web(
            &member_cookie,
            Method::PATCH,
            &format!("/api/users/{member_id}"),
            Some(json!({"username": "renamed-member", "display_name": "My Profile"})),
        )
        .await;
    assert_eq!(updated["user"]["username"], "renamed-member");
    assert_eq!(updated["user"]["display_name"], "My Profile");

    let (status, body) = request(
        &app,
        Some(&member_cookie),
        Method::POST,
        &format!("/api/users/{member_id}/password"),
        Some(json!({"current_password": "wrong", "password": "newpassword123"})),
    )
    .await;
    assert_eq!(status, 400);
    assert_eq!(body["error"]["code"], "INVALID_PASSWORD");

    let changed = app
        .web(
            &member_cookie,
            Method::POST,
            &format!("/api/users/{member_id}/password"),
            Some(json!({"current_password": "password123", "password": "newpassword123"})),
        )
        .await;
    assert_eq!(changed["changed"], true);
    let renamed_cookie = login_as(&app, "renamed-member", "newpassword123").await;

    let (status, _) = request(
        &app,
        Some(&renamed_cookie),
        Method::PATCH,
        &format!("/api/users/{admin_id}"),
        Some(json!({"username": "not-allowed", "display_name": ""})),
    )
    .await;
    assert_eq!(status, 403);
    let (status, _) = request(
        &app,
        Some(&renamed_cookie),
        Method::DELETE,
        &format!("/api/users/{admin_id}"),
        None,
    )
    .await;
    assert_eq!(status, 403);

    let admin_cookie = login_as(&app, "user-admin", "password123").await;
    let admin_list = app
        .web(&admin_cookie, Method::GET, "/api/users", None)
        .await;
    assert_eq!(admin_list["users"].as_array().unwrap().len(), 3);

    let (status, _) = request(
        &app,
        Some(&admin_cookie),
        Method::PATCH,
        &format!("/api/users/{root_id}"),
        Some(json!({"username": "not-allowed", "display_name": ""})),
    )
    .await;
    assert_eq!(status, 403);
    let (status, _) = request(
        &app,
        Some(&admin_cookie),
        Method::DELETE,
        &format!("/api/users/{root_id}"),
        None,
    )
    .await;
    assert_eq!(status, 403);

    app.web(
        &admin_cookie,
        Method::POST,
        &format!("/api/users/{member_id}/password"),
        Some(json!({"password": "admin-reset-123"})),
    )
    .await;
    login_as(&app, "renamed-member", "admin-reset-123").await;

    let peer_admin_id = app
        .web(
            &root_cookie,
            Method::POST,
            "/api/users",
            Some(json!({
                "username": "peer-admin",
                "password": "password123",
                "role": "admin"
            })),
        )
        .await["user"]["id"]
        .as_str()
        .unwrap()
        .to_string();
    let (status, body) = request(
        &app,
        Some(&admin_cookie),
        Method::POST,
        &format!("/api/users/{peer_admin_id}/password"),
        Some(json!({"password": "peer-reset-123"})),
    )
    .await;
    assert_eq!(status, 400);
    assert_eq!(body["error"]["code"], "INVALID_PASSWORD");

    let (status, body) = request(
        &app,
        Some(&admin_cookie),
        Method::POST,
        &format!("/api/users/{peer_admin_id}/password"),
        Some(json!({"current_password": "wrong", "password": "peer-reset-123"})),
    )
    .await;
    assert_eq!(status, 400);
    assert_eq!(body["error"]["code"], "INVALID_PASSWORD");

    app.web(
        &admin_cookie,
        Method::POST,
        &format!("/api/users/{peer_admin_id}/password"),
        Some(json!({"current_password": "password123", "password": "peer-reset-123"})),
    )
    .await;
    login_as(&app, "peer-admin", "peer-reset-123").await;

    app.web(
        &root_cookie,
        Method::POST,
        &format!("/api/users/{peer_admin_id}/password"),
        Some(json!({"password": "superadmin-reset-123"})),
    )
    .await;
    login_as(&app, "peer-admin", "superadmin-reset-123").await;

    let (status, body) = request(
        &app,
        Some(&root_cookie),
        Method::POST,
        &format!("/api/users/{root_id}/password"),
        Some(json!({"password": "new-root-password"})),
    )
    .await;
    assert_eq!(status, 400);
    assert_eq!(body["error"]["code"], "INVALID_PASSWORD");

    let deleted = app
        .web(
            &admin_cookie,
            Method::DELETE,
            &format!("/api/users/{member_id}"),
            None,
        )
        .await;
    assert_eq!(deleted["deleted"], true);
    let (status, _) = request(&app, Some(&renamed_cookie), Method::GET, "/api/users", None).await;
    assert_eq!(status, 401);

    let (status, _) = request(
        &app,
        Some(&admin_cookie),
        Method::DELETE,
        &format!("/api/users/{admin_id}"),
        None,
    )
    .await;
    assert_eq!(status, 403);

    app.cleanup().await;
}
