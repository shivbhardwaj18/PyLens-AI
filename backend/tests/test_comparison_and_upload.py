import time

RISKY_CODE = """import hashlib

password = "SuperSecret123"


def bad_fn(a, b, c, d, e, f, g):
    if a:
        if b:
            if c:
                if d:
                    return hashlib.md5(password.encode()).hexdigest()
    return None
"""

CLEAN_CODE = """def add_numbers(a: int, b: int) -> int:
    \"\"\"Return the sum of two integers.\"\"\"
    return a + b
"""


def _wait_for_completion(client, headers, analysis_id, timeout=10):
    start = time.time()
    while time.time() - start < timeout:
        resp = client.get(f"/api/analysis/{analysis_id}/status", headers=headers)
        assert resp.status_code == 200
        status = resp.json()["status"]
        if status in ("COMPLETED", "FAILED"):
            return status
        time.sleep(0.15)
    raise TimeoutError("Analysis did not complete in time")


def test_before_after_comparison(client, auth_headers):
    r1 = client.post(
        "/api/analysis",
        json={"code": RISKY_CODE, "filename": "before.py"},
        headers=auth_headers,
    )
    assert r1.status_code == 202
    before_id = r1.json()["id"]
    assert _wait_for_completion(client, auth_headers, before_id) == "COMPLETED"

    r2 = client.post(
        "/api/analysis",
        json={"code": CLEAN_CODE, "filename": "after.py"},
        headers=auth_headers,
    )
    assert r2.status_code == 202
    after_id = r2.json()["id"]
    assert _wait_for_completion(client, auth_headers, after_id) == "COMPLETED"

    cmp_resp = client.get(
        f"/api/analysis/compare?before_id={before_id}&after_id={after_id}",
        headers=auth_headers,
    )
    assert cmp_resp.status_code == 200
    data = cmp_resp.json()
    assert data["outcome"] == "improved"
    assert data["quality_score_diff"] > 0
    assert data["smell_count_diff"] <= 0
    assert data["security_count_diff"] < 0
    assert "security" in data["sub_score_diffs"]
    assert data["before"]["id"] == before_id
    assert data["after"]["id"] == after_id


def test_comparison_user_isolation(client):
    tok_a = client.post(
        "/api/auth/register",
        json={"email": "cmp_user_a@example.com", "password": "password123"},
    ).json()["access_token"]
    tok_b = client.post(
        "/api/auth/register",
        json={"email": "cmp_user_b@example.com", "password": "password123"},
    ).json()["access_token"]
    h_a = {"Authorization": f"Bearer {tok_a}"}
    h_b = {"Authorization": f"Bearer {tok_b}"}

    a1 = client.post("/api/analysis", json={"code": RISKY_CODE}, headers=h_a).json()["id"]
    b1 = client.post("/api/analysis", json={"code": CLEAN_CODE}, headers=h_b).json()["id"]
    assert _wait_for_completion(client, h_a, a1) == "COMPLETED"
    assert _wait_for_completion(client, h_b, b1) == "COMPLETED"

    # User B must not be able to compare User A's analysis
    resp = client.get(f"/api/analysis/compare?before_id={a1}&after_id={b1}", headers=h_b)
    assert resp.status_code == 404


def test_python_file_upload_validation(client, auth_headers, monkeypatch):
    # 1. Valid .py file (contains code that would fail if executed — must only be statically parsed)
    dangerous_static_code = b'def boom():\n    raise RuntimeError("must never execute")\n'
    ok_resp = client.post(
        "/api/analysis/upload",
        files={"file": ("module.py", dangerous_static_code, "text/x-python")},
        headers=auth_headers,
    )
    assert ok_resp.status_code == 202
    aid = ok_resp.json()["id"]
    assert _wait_for_completion(client, auth_headers, aid) == "COMPLETED"

    # 2. Reject non-.py extension
    bad_ext = client.post(
        "/api/analysis/upload",
        files={"file": ("notes.txt", b"print('hi')", "text/plain")},
        headers=auth_headers,
    )
    assert bad_ext.status_code == 400

    # 3. Reject empty file
    empty_resp = client.post(
        "/api/analysis/upload",
        files={"file": ("empty.py", b"   \n", "text/x-python")},
        headers=auth_headers,
    )
    assert empty_resp.status_code == 400

    # 4. Reject non-UTF8 binary file
    bin_resp = client.post(
        "/api/analysis/upload",
        files={"file": ("binary.py", b"\xff\xfe\x00\x01", "application/octet-stream")},
        headers=auth_headers,
    )
    assert bin_resp.status_code == 400

    # 5. Reject oversized file
    monkeypatch.setenv("MAX_UPLOAD_SIZE_BYTES", "50")
    large_resp = client.post(
        "/api/analysis/upload",
        files={"file": ("big.py", b"x = 1\n" * 20, "text/x-python")},
        headers=auth_headers,
    )
    assert large_resp.status_code == 413


def test_llm_usage_endpoint_for_user(client, auth_headers):
    code = "def sample_for_usage_endpoint():\n    return 123\n"
    r = client.post("/api/analysis", json={"code": code, "filename": "usage.py"}, headers=auth_headers)
    assert r.status_code == 202
    aid = r.json()["id"]
    assert _wait_for_completion(client, auth_headers, aid) == "COMPLETED"

    usage_resp = client.get("/api/analysis/llm-usage", headers=auth_headers)
    assert usage_resp.status_code == 200
    body = usage_resp.json()
    assert body["total_requests"] >= 1
    assert body["api_key_configured"] is False
    assert body["pricing_configured"] is False
    assert body["total_estimated_cost_usd"] is None
    assert len(body["logs"]) >= 1
