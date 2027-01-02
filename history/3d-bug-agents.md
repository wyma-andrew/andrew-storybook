# 3D bug agents

Covers: `.agents/skills/3d-bug/`, `.claude/agents/3d-fixer.md`, `.claude/agents/3d-checker.md`, `scripts/shot-pictures.mts`, `scripts/story-cases.mts`.

## 2027-01-01 — Two agents, started from the chat

**Decision, by the user:** the earlier 3D agent loop did not work out. Bugs are now reported in the Claude Code chat. One agent finds and fixes, a second one checks, the fix goes back once, and the user decides when it still does not pass. The user asked to avoid over-engineering.

- **Replaces the loop of `feat/3d-agent-loop`**, which was never merged: no runner, no worker, no start form. Only its way of drawing shots in headless Chrome was taken over.
- **One correction, then the user.** The old loop rejected agents that talk until they agree, because nothing guarantees an end. The limit keeps that reasoning.
- **The checker draws the pictures itself and reads the fixer's explanation last,** so that it does not repeat the fixer's mistake. It cannot use the edit tools, but it has a shell, so "never edits" is an instruction and not a lock.
- **Measurements decide, not the eye.** In the 2026-12-28 calibration on that branch, Claude wrongly failed 3 of 7 good frames by looking. So an unclear case is UNSURE and goes to the user.
- **One shared skill, not four.** The steps of each agent are in its own file; the skill holds the workflow and the facts both need.
- **Rejected:** installing public skills. `CloudAI-X/threejs-skills` is written for three.js 0.188 while the project has 0.180, and the two of its skills that were read hold little about projection, visibility or orientation. A film craft skill for the checker could turn the director's choices into bugs.
- A lesson enters the skill only after the user approves it. Nothing is installed from the web by an agent.
- **Buddha Stories only, by the user.** The skill lists the paths the agents may read and change, and only the matching sections of the project documents. This is an exception to reading `PROJECT_MEMORY.md` and `ARCHITECTURE.md` in full. It is an instruction, not a technical lock.
- **Left open:** the short record of each bug in the database with a drawer to read it.
- **Not verified:** a real bug with both agents. Only the picture script was tried, on one benchmark shot without code changes.

## 2027-01-02 — Three routes by size

**Decision, by the user:** the number of agents follows the size of the bug. This supersedes "one agent finds and fixes, a second one checks" for every bug; that is now the large route only. The table is in the skill.

- **Why.** In the first real use the main session had already proven the causes of three faults, and the fixer then had to read the same code and history again. The user found it slow and asked for fewer tokens.
- **The checker stays for camera, staging and shapes,** because such a change can move shots nobody looked at.
- **Accepted consequence:** a small fix has no independent check. It relies on the failing test and the before and after pictures.
- **Shots come from a script.** `story-cases.mts` receives the plan from the signed-in page, so no database key is used. The project data stays outside git.
- **The benchmark is drawn once, at the end.** Only affected shots are drawn while working.
- **The checker was kept, by the user,** after considering to drop it. In the first real use the fixer took about 16 minutes and the checker about 7, and the checker found two faults the fixer had missed: real hills named like "foothills" taken for buildings, and a prompt that gave a lying person a face toward the camera. Neither was visible in the reported shots; both would have come up in later stories.
- **Both faults were of the small kind,** which has no checker. So the small route asks for tests beyond the report: other names, all poses and views, and a comparison of old and new over the saved data.
- **A second check is limited** to the failed points and to what the correction changed.
- **Not measured:** how much time and how many tokens the new routes save.
