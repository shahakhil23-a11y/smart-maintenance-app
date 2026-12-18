# Maintainly — Smart Maintenance Request Management System

**SFWRTECH 4DS3 · Data Structures and Algorithms · Fall 2026**  
**Student:** Akhil Shah · McMaster University

Maintainly is a working browser-based maintenance request dashboard designed for my Data Structures and Algorithms final portfolio. Maintenance teams can register issues, rank urgent work, dispatch a ticket, update details, search due dates, and maintain history.

## Live website

After turning on GitHub Pages in the repository's **Settings → Pages → Deploy from a branch → main → /(root)**, open:

**https://shahakhil23-a11y.github.io/smart-maintenance-app/**

Note: the URL becomes active only after GitHub Pages is enabled and deployment finishes.

## Features

- Create requests with title, severity (1 critical to 4 low), due date and description.
- Dispatch the most urgent open request via the binary Min-Heap.
- Edit title, severity, due date or description; the indexes rebalance automatically.
- Close tickets while preserving their history.
- Find an exact ticket ID through a hash table.
- Search open and in-progress tickets in a due-date range with an AVL tree.
- Filter by status, show recent activity and track overdue tickets.
- Save in browser localStorage, export/import a JSON backup, and restore six sample requests.

## Data structures and running times

| Structure | Purpose | Complexity |
|---|---|---|
| Indexed binary Min-Heap | Keep OPEN tickets in dispatch order by severity, then due date, creation time and ID | Peek O(1); insert, dispatch, and reprioritize O(log n) |
| Hash table (JavaScript Map) | Map ticket ID to record, retain closed-ticket history | Expected O(1) lookup |
| AVL tree | Store active tickets keyed by due date and ID, support date range search | Insert/delete O(log n); range query O(log n + k) |

Here **n** is the number of indexed tickets and **k** is the number of returned results. Rebalancing the heap or AVL tree is logarithmic. Dashboard display sorting is for presentation only; dispatch uses the heap root, not the sorted display.

## Source structure

- index.html — application page, forms and dashboard containers
- styles/main.css — responsive layout and visual design
- js/core.js — indexed heap, AVL tree, data validation, TicketManager
- js/app.js — UI events, localStorage, filters and rendering
- tests/core.test.js — algorithm and workflow tests
- package.json — test command

## Run locally

Use a local HTTP server (ES modules usually won't work if you double-click an HTML file):

    python -m http.server 8000

Then go to http://localhost:8000.

## Run tests

Node.js 18+ is recommended. No npm dependencies are required:

    npm test

The eight tests cover priority ordering, index updates, AVL rotations, arbitrary heap removals, ticket lifecycle, backup/restore, invalid inputs, and randomized workflow operations.

## Limitations

This is an educational **single-user client-side prototype**, not a server-based CMMS. It does not implement authentication, concurrent multi-user updates, shared databases, external notifications, or real technician assignments. Data stays in the current browser and may be erased if browser storage is cleared. Export a JSON backup when needed.

## Portfolio link

Repository: https://github.com/shahakhil23-a11y/smart-maintenance-app

Developed as an optional working prototype for a course that requires a design portfolio.