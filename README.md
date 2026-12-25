# Life Hub

My personal life hub: one private place for my day, habits, fitness, coding, research and EduMoon notes.

Built by Vikas Kapuganti.

## What is inside

- **Today**: tasks from every area (unfinished ones carry over until done), habits, today's gym day, runs, research goal, race reminders, and tiles for every section.
- **Streaks**: a day streak, a streak per habit and a gym streak. You earn a streak freeze every 7 days in a row (up to 2). Sunday is a rest day and never breaks the gym streak.
- **EduMoon**: private pending notes, plus a button that opens the EduMoon team portal.
- **Social media**: opens MySocial, the client content tracker.
- **Coding**: course progress, coding sessions, GitHub projects and the DSA topic list.
- **Research**: paper stages, this month's goal, reading list, survey responses by college, writing progress and a PhD shortlist.
- **Fitness**: weekly split (Mon legs, Tue chest and shoulders, Wed metcon, Thu arms and lats, Fri abs, Sat metcon, Sun rest), workout log with "last time" and automatic PRs, metcon log, run log (treadmill or outdoor), best times, race countdowns, goal ladder and body weight.
- **Habits**: add your own habits and tick the last 7 days.
- **Settings**: links to the team portal and MySocial, login status and backup.

## Life Plan

The `plan/` folder is a newer daily planner with a login: today, calendar, tasks, clients, fitness, food and diary. The page is public but holds no personal data. Everything is stored in Supabase and only the owner's account can read it.

## Run it

It is plain HTML, CSS and JavaScript. No install needed.

1. Upload the files to a GitHub repo (for example `life-hub` on github.com/vikaskapuganti).
2. In the repo go to Settings > Pages, choose "Deploy from a branch", pick `main` and `/ (root)`, then Save.
3. Open the link GitHub gives you. On first use, open Settings and paste the team portal and MySocial links.

Without Supabase the app saves data on that device only.

## Turn on login and sync (phone and laptop)

1. In Supabase, open your project (you can reuse the one you already have) and go to SQL Editor. Paste everything from `supabase/setup.sql` and click Run.
2. Go to Authentication > Users > Add user. Enter your email and a password, and tick "Auto confirm user".
3. Go to Project Settings > API. Copy the Project URL and the anon public key.
4. Paste both into `js/config.js`, then upload that file to GitHub again.

After this the app asks you to log in, and your data is saved to your account. Only you can read it: the table is locked so each user can see only their own row.

## Backup

Settings > Download backup saves all your data as a file. Restore from backup loads it again.
