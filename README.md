# Screens in Schools: student ambassador page

One static page for Student State Ambassadors. Add the state to the address, for example `/?ca`, and enter the passphrase.

This repository holds no data. The page reads one encrypted file per state, which is refreshed elsewhere, and opens it
in the browser. Never commit a school list, a passphrase or a response file here.

## Shared statuses and links

`sync/Code.gs` keeps each state's school statuses and saved links the same in every browser. It is a Google Apps Script web
app attached to a Google Sheet, and it only ever receives encrypted text.

1. Make a new Google Sheet, then choose Extensions, Apps Script.
2. Replace what is there with `sync/Code.gs` and save.
3. Choose Deploy, New deployment, Web app. Execute as: Me. Who has access: Anyone.
4. Put the web app's address (it ends in `/exec`) in `SYNC` near the top of the script in `index.html`.

If a state's passphrase is changed, delete that state's row in the Sheet.
