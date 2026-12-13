# Fazee Money Manager: Stage 1

## PC setup (Windows)
Open PowerShell and run these one at a time:

    winget install Git.Git
    winget install OpenJS.NodeJS.LTS
    winget install EclipseAdoptium.Temurin.21.JDK

Close PowerShell and open it again. Check with `git --version`, `node --version` (22 or newer) and `keytool -help`. If keytool is not found, run it from the JDK's bin folder in C:\Program Files\Eclipse Adoptium.
Also get VS Code and a free GitHub account. Android Studio is NOT needed: GitHub builds the APK.

## Preview on the PC
    npm install
    npm run dev

## Create the signing key (once)
Run this OUTSIDE the project folder and choose a strong password:

    keytool -genkeypair -v -keystore fazee.jks -alias fazee -keyalg RSA -keysize 2048 -validity 10000
    [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\fazee.jks")) | Set-Content fazee.b64

Keep fazee.jks and the password in two safe places. Never upload the .jks to the repo.

## Build on GitHub
1. Create a PRIVATE repository named fazee-money-manager (empty, no README).
2. In it: Settings > Secrets and variables > Actions. Add KEYSTORE_BASE64 (contents of fazee.b64) and KEYSTORE_PASSWORD.
3. In the project folder:

       git init -b main
       git add .
       git commit -m "Stage 1"
       git remote add origin https://github.com/YOUR_USERNAME/fazee-money-manager.git
       git push -u origin main

   GitHub asks for a personal access token instead of your password. Give it repo and workflow access.
4. Open the Actions tab, wait for the green tick, and download the fazee-money-manager artifact.
5. Unzip it, send the APK to your phone, and allow "Install unknown apps".

## Optional: Android Studio
Needs version 2025.2.1 or newer. Run `npm run build`, then `npx cap add android`, then `npx cap open android`, then Build > Generate Signed App Bundle / APK, using the same key. A local build has version 1, so it will not install over a newer GitHub build unless you raise versionCode in android/app/build.gradle.

## Folders
- src/ : app screens and styles (later: db/, money/, chat/, ai/)
- .github/workflows/ : builds and signs the APK
- android/ : generated, not committed

## Planned database (created in Stage 2)
| Table | Holds | Stage |
|---|---|---|
| accounts | Bank, Cash, Emergency Fund, opening balance | 2 |
| categories | name, hidden | 2 |
| transactions | type, paisa, from/to account, category, comment, date, message, person | 2 |
| settings | salary date, preferences | 2 |
| messages | original chat text, status | 3 |
| learned_words | corrections and shortcuts | 3, 8 |
| people | udhaar persons, due dates | 4 |
| budgets, recurring, goals | limits, repeats, targets | 5 |
| receipts | photo file for a transaction | 9 |

Balances are calculated from transactions, so they cannot drift.

## Stage 1 checks
- Installs and opens in airplane mode.
- All five tabs work in light and dark mode.
- A second build (Actions > Run workflow) installs over the first.

## Stage 2: update and test
Copy these files over your project folder, then:

    git add .
    git commit -m "Stage 2"
    git push

Install the new APK over the old one. The database works only on the phone, not in `npm run dev`.
To back up, tap More > Back up and choose Google Drive or another safe place.

Checks (start with zero balances):
1. Income 50,000 to Bank; transfer 10,000 to Cash; transfer 5,000 to Emergency Fund; expense 2,000 from Cash.
   Result: Bank 35,000, Cash 8,000, Fund 5,000, spent 2,000.
2. Close and reopen: nothing is lost.
3. Back up, delete an entry, restore: it returns.

## Stage 3: update and test
Back up first (More > Back up), then copy the files, commit, push and install over the old app.

1. "Paid 1,200 cash for bike repair, changed brake pads": Cash, expense, Repairs (new), comment filled.
2. "petrol 500 and lunch 300": two entries from Bank.
3. "10000 ATM se nikale": transfer Bank to Cash, not an expense.
4. "hello there": stays Pending.

## Stage 4: update and test
Back up first, then copy the files, commit, push and install over the old app.

1. "Gave 2,000 to Ahmed": Bank falls 2,000, Ahmed owes 2,000, expenses unchanged.
2. "Ahmed returned 500": Ahmed owes 1,500.
3. "Borrowed 5,000 from Ali": Bank rises, you owe Ali.
4. "Lunch 900, Ali will pay me 300": expense 600, Ali's debt changes by 300.

## Stage 5: update and test
Back up first, then copy the files, commit, push and install over the old app.

1. A budget with only a start date saves and resets on your salary day.
2. "End today", then "Copy to next month" fills a new budget starting on your next salary day.
3. A transfer or udhaar entry does not change any budget.
4. Spend past 80%: a warning appears on the chat screen.

## Stage 6: update and test
Run `git pull`, back up, copy the files, commit, push and install over the old app.

1. Add up one month in History by hand; it matches Stats.
2. Choose an empty month: it says there is no spending.
3. Each suggestion shows its numbers and can be dismissed.

## Stage 7: AI (optional)
Back up first, then update as before. In More > AI: choose Yes, keep the Gemini address (or use another OpenAI-compatible one), type a model name from your provider's current list and paste your key.

1. Offline, type an unusual sentence; reconnect and confirm it.
2. Use a wrong key: an error shows and the message stays pending.
3. Ask "how much on food this month?" (works offline).

## Stage 8: update and test
Back up first, then update as before. Try:
- teach chai = tea 100 cash   (tap Learn, then type: chai)
- change the last one to 600
- delete that
- my cash is actually 4000
- set food budget 10000 from 1 January
- can i spend 3000 today?
- find petrol

## Stage 9: update and test
Back up first, then update as before.

1. History > Receipt: add a photo, then open it.
2. More > Back up: save the file to Drive and check it is there. Only then clear the app's data, restore and compare balances.
3. More > Excel export: open the file and check totals.
4. Turn on the lock, save the recovery code, close and reopen.
