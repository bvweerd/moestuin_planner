# Google Drive

A garden can be kept as a JSON file in the user's own Google Drive (`app/js/ui/drive.js`, `app/js/ui/drivemenu.js`), to open it on
another device or to work on it with others. The browser talks to Google itself; the app has no server. The button *Drive*
appears only when `app/drive.json` holds the keys of a Google Cloud project.

## What it does

- **Save in Drive**: the first time a new file, after that the same one. The whole garden goes along, also diary, store and picture.
- **Open from Drive**: Google's Picker shows the files; the garden opens beside your own, or in the place of the same garden
  when nothing was changed here.
- **Copy link for others**: `…/app/?drive=<file id>`. Share the file itself in Drive first. The other person opens the link and
  picks the file once, which gives the app access to that one file.
- **Nothing is overwritten.** Before saving, the revision in Drive is compared with the one opened or saved last. Did somebody else
  save, then the user chooses: open theirs and keep mine beside it, or save mine as a new file. Drive has no conditional write:
  two saves within the same second can still cross, and the revisions in Drive keep both.
- While signed in it looks every minute for a newer version, and takes it over only when nothing was changed here.
- Which file belongs to a garden is kept in the browser (`mp.drive.<garden>`), not in the garden, so a share link holds no Drive id.

It is not live editing together: that would need a server.

## Access

Scope `https://www.googleapis.com/auth/drive.file`: only files that the app made or that the user picked with it. Google Identity
Services gives an access token of about an hour, kept in memory only. Google's scripts are loaded after the first click.

## Set it up (once, by the owner of the site)

1. [Google Cloud console](https://console.cloud.google.com/): make a project; enable the **Google Drive API** and the **Google
   Picker API**.
2. *OAuth consent screen*: External, scope `drive.file`. While it is in *Testing*, add the accounts that may use it as test users;
   publish it to let anyone in.
3. *Credentials* → *OAuth client ID*, type *Web application*, authorised JavaScript origins `https://bvweerd.github.io` and, to try
   it locally, `http://localhost:8000`.
4. *Credentials* → *API key*, restricted to the Google Picker API and to the site as HTTP referrer.
5. Put the client ID, the API key and the **project number** (`appId`) in `app/drive.json`, and run `npm run sw`. These are not
   secrets: every browser gets them, and the origins and the referrer keep them to this site. Another app on the same site can use
   the same project.

## Tested

`test/drive.test.mjs` and `test/ui/drive.spec.mjs` run it against a Drive in memory (`test/fakedrive.mjs`) with a stand-in for the
sign-in and the Picker. **Not yet tried against Google itself**: do that once the keys are in place, and look in the console for
hosts that the content security policy refuses.
