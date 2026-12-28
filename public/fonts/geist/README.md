# Geist and Geist Mono, cut down for the shared calendar

The calendar (`src/DateCalendar.tsx`) is drawn in the typeface of the calendar video I was given (my request, 2026-12-28) (Geist, and Geist Mono for the small time and week letters). Both are under the SIL Open Font License (OFL.txt here).
The two files are the variable fonts cut down to the letters, digits and signs the calendar writes (and to the weights it uses: Geist 300-600, Geist Mono 400-500), 17 KB and 9 KB.

The content security policy lets fonts come only from the app itself, so each app serves them from its own `public/fonts/geist/` folder, the way it serves its other fonts:

    geist-calendar.woff2
    geist-mono-calendar.woff2
    OFL.txt

Each app has a test that its copies are byte for byte these files (they reach the app inside `node_modules/dsp-shared/src/fonts/geist/`) (so a font is changed here once and copied three times, never edited in one app). If a file is missing the calendar still works, in the app's own font.
