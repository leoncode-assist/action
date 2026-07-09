# leoncode-assist/action

GitHub Action für KI-gestützte Pull-Request-Reviews mit Inline-Kommentaren über eine GitHub-App-Identität. Die Review-Kommentare werden mit dem Token der installierten App erstellt und erscheinen dadurch als App-Bot, z. B. `leoncode-assist[bot]`, nicht als `github-actions[bot]`.

## Verwendung

Lege in jedem Ziel-Repository einen Workflow wie diesen an:

```yaml
name: AI code review

on:
  pull_request_target:
    types: [opened, synchronize, reopened, ready_for_review]

permissions:
  contents: read
  pull-requests: write

jobs:
  ai-review:
    if: ${{ !github.event.pull_request.draft }}
    uses: leoncode-assist/action/.github/workflows/ai-review.yml@v1
    with:
      app_client_id: ${{ vars.LEONCODE_ASSIST_APP_CLIENT_ID }}
      base_url: ${{ vars.OMNIROUTE_BASE_URL }}
      model: gpt-5.5(medium),deepseek-v4-pro(high)
      context_mode: smart
      request_changes_threshold: high
      approve_on_no_findings: true
    secrets:
      LEONCODE_ASSIST_APP_PRIVATE_KEY: ${{ secrets.LEONCODE_ASSIST_APP_PRIVATE_KEY }}
      OMNIROUTE_API_KEY: ${{ secrets.OMNIROUTE_API_KEY }}
```

## GitHub-App einrichten

1. Erstelle in der Organisation `leoncode-assist` eine GitHub App, idealerweise mit dem Namen `leoncode-assist`.
2. Vergib diese Repository-Berechtigungen:
   - `Contents: Read-only`
   - `Pull requests: Read and write`
   - `Metadata: Read-only`
3. Webhooks sind für diese V1 nicht nötig.
4. Installiere die App in den Ziel-Repositories.
5. Hinterlege in den Ziel-Repositories oder auf Organisationsebene:
   - Variable `LEONCODE_ASSIST_APP_CLIENT_ID`
   - Secret `LEONCODE_ASSIST_APP_PRIVATE_KEY`
   - Variable `OMNIROUTE_BASE_URL`
   - Variable `OMNIROUTE_MODEL`
   - Secret `OMNIROUTE_API_KEY`

Falls dieses Repository privat bleibt, muss GitHub Actions in den Repository-Einstellungen den Zugriff aus den Ziel-Repositories erlauben.

## Sicherheit

Der wiederverwendbare Workflow ist für `pull_request_target` gedacht, führt aber keinen Code aus dem Pull Request aus und checkt den PR-Branch nicht aus. Die Action liest Diff, Dateien und Kontext ausschließlich über die GitHub API und behandelt PR-Texte, Dateiinhalte, Dateinamen und Kommentare als nicht vertrauenswürdige Eingaben.

## Entwicklung

```bash
npm ci
npm run verify
```

`dist/index.js` wird gebündelt committed, damit Ziel-Repositories die Action ohne Installationsschritt ausführen können.

## Mehrere Modelle

`model` akzeptiert Komma- oder Zeilen-getrennte Modellangaben. Jede Angabe läuft als eigener Matrix-Job und schreibt einen eigenen Review:

```yaml
with:
  model: gpt-5.5(medium),deepseek-v4-pro(high)
```

Das Reasoning-Level kann pro Modell in Klammern angegeben werden: `minimal`, `low`, `medium` oder `high`. Alternativ kannst du einen Default für alle Modelle ohne Klammer setzen:

```yaml
with:
  model: gpt-5.5,deepseek-v4-pro(high)
  reasoning_effort: medium
```
