# BeSafe-2026-hackathon queenB

**A Chrome extension that makes Instagram safer in the moment.** BeSafe spots harmful text in posts, comments and DMs, warns the user, and suggests a kinder way to respond. An admin dashboard lets the team tune the safety rules and see what is being flagged.

> QueenB Hackathon · Team 8 · 4 weeks · Demo day: **23 December 2026**

---

## The idea

Harmful content on social media reaches users before anyone can step in. Platform moderation acts after the fact, and only on what gets reported. BeSafe acts at the moment it matters, on both sides of the conversation:

| | What BeSafe does |
| --- | --- |
| **Incoming** | Harmful posts, comments and messages get a warning badge and a short explanation. High-severity text is blurred until the user chooses to reveal it. |
| **Outgoing** | Before the user sends a DM, BeSafe flags risky wording and offers safer alternatives. |
| **Oversight** | Every flag becomes an anonymized report, so admins can spot trends and improve the rules. |

The user always stays in control: BeSafe warns and suggests, it never blocks or reports on its own.

## How it works

```mermaid
flowchart LR
    subgraph IG["Instagram (instagram.com)"]
        P["Posts & comments"]
        D["DMs: history & input box"]
    end

    subgraph EXT["Chrome extension"]
        R["DOM reader"]
        UI["Warning badge & popover<br/>reason + safer alternatives"]
    end

    subgraph BE["Backend"]
        API["Scan API<br/>POST /api/scan"]
        RX["Regex rule engine<br/>normalize → match → severity"]
        AI["AI check<br/>(optional, stretch)"]
        DB[("Database<br/>rules · redacted reports")]
    end

    subgraph ADM["Admin dashboard"]
        RU["Rules"]
        RE["Reports"]
        ST["Stats"]
    end

    P --> R
    D --> R
    R -- "text + source" --> API
    API --> RX
    RX -.->|weak match only| AI
    AI -.-> API
    RX --> DB
    API -- "flagged · severity · reason · alternatives" --> UI
    DB --> RE
    DB --> ST
    RU -- "rule changes apply on next scan" --> DB
```

1. The extension reads text as it appears on Instagram and sends it to the backend.
2. The backend normalizes the text and checks it against **regex and keyword rules**. Each rule has a category, a severity, a reason and pre-written safer alternatives.
3. If the text is harmful, the extension shows a warning badge; the backend saves a **redacted** report (no usernames, no personal details).
4. Admins manage rules and review reports and stats in the dashboard.

An **optional AI layer** (stretch goal) can double-check "weak" regex matches that depend on context and rewrite outgoing messages. BeSafe works fully without it.

## Repository structure

> Baseline structure. It may change after Tech Design, but every change is agreed with the team.

```
besafe-2026/
├── frontend/
│   ├── extension/         # Chrome extension: reads Instagram, shows warnings
│   └── admin-dashboard/   # Admin UI: rules, reports, stats
├── backend/               # Scan API, rules check, database
└── docs/                  # Spec, Tech Design, API contract, QA
```

## Git workflow

```mermaid
gitGraph
    commit id: "init"
    branch development
    checkout development
    commit id: "skeleton"
    branch feature/M6-dom-reader
    checkout feature/M6-dom-reader
    commit id: "DOM reader"
    checkout development
    merge feature/M6-dom-reader id: "PR approved"
    checkout main
    merge development id: "v0.1" tag: "v0.1"
```

- **`main`**: stable code only. Updated at milestones and tagged (`v0.1`, `v0.2`, `v1.0`).
- **`development`**: the integration branch. All work merges here first.
- **Feature branches**: one per task, branched from `development`, named after the Notion task: `feature/M6-dom-reader`, `fix/badge-position`.
- **Pull requests** go into `development`, link to the Notion task, and need **one approving review** before merging.
- Never push directly to `main` or `development`.

### Definition of Done

A task is done when:

- [ ] The code is on its own branch and the PR links to its Notion task
- [ ] At least one teammate reviewed and approved it
- [ ] It runs locally following this README
- [ ] It matches the API contract in `docs/`
- [ ] No API keys, passwords or personal data in the code or logs
- [ ] The Notion status and the relevant docs are updated

## Getting started

> Setup instructions will be added with the project skeleton, after Tech Design.

```bash
git clone <repo-url>
cd besafe-2026
git checkout development
```

## Team

| Role | Member |
| --- | --- |
| Product Manager | Eden Edri |
| UI / UX | Maayan Shani |
| Lead Dev | Noa Agassi, Devory Fishman |
| Storytelling + Product | Chani |
| QA + Compliance | Shira Ashual |

## Links

- **Notion workspace (tasks & status):** [Hackathon Team Workspace — BeSafe 2026](https://app.notion.com/p/Hackathon-Team-Workspace-4-Weeks-BeSafe-2026-51955cde6d1282e98ac081edb95ab39a)
- **Product spec:** `docs/` (coming soon)
- **Figma:** _TBD_
