# Contributing to NEXUS AI

Thank you for contributing to open-source defensive cybersecurity tooling!

## Guidelines

1. **Defensive Use Only**: Only contribute tools designed for authorized security auditing, hardening, diagnostics, and software analysis.
2. **Never Commit Secrets**: Do not include API keys, tokens, `.env` files, or `.db` files in pull requests.
3. **Human-in-the-Loop**: Any action modifying local files or invoking system commands must go through `core.permissions.PermissionManager`.
4. **Tests**: Add or update unit tests in `tests/test_integration.py` and verify with:

```bash
python3 -m unittest discover -s tests -v
```
