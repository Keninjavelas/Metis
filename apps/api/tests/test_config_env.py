from app.core.config import Settings


def test_lists_accept_comma_separated_values(monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://a.example, https://b.example")
    monkeypatch.setenv("ALLOWED_UPLOAD_EXTENSIONS", ".pdf,.csv")
    monkeypatch.setenv("JIRA_ALLOWED_HOSTS", ".atlassian.net,example.com")

    settings = Settings(_env_file=None)

    assert settings.allowed_origins == ["https://a.example", "https://b.example"]
    assert settings.allowed_upload_extensions == [".pdf", ".csv"]
    assert settings.jira_allowed_hosts == [".atlassian.net", "example.com"]


def test_lists_still_accept_json_arrays(monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", '["https://a.example","https://b.example"]')

    settings = Settings(_env_file=None)

    assert settings.allowed_origins == ["https://a.example", "https://b.example"]
