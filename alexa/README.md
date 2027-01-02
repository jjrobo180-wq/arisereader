# Arise To Do for Alexa

The server side is in this repository and runs on Render with the website:

- Account linking: `server/alexaOAuth.ts` (`/oauth/alexa/authorize`, `/oauth/alexa/token`; in the app `GET /api/alexa/link`, `POST /api/alexa/revoke`)
- The skill: `server/alexaSkill.ts` (`POST /api/alexa`), wired in `server/routes.ts`
- The skill's manifest and voice model: `alexa/skill-package/`

What it does: add to the shopping list or to-dos, read the list, say what's next, announce on the Kindle, log water,
log potty trips, start a Kindle timer, and press a Kindle Home button. It uses the hub picked when linking
(FamilyHub or LifeHub), never WorkHub.

## Setting it up (the owner)

1. **Amazon developer account.** Sign in at https://developer.amazon.com with the Amazon account you want to own the
   skill, and open the Alexa developer console.
2. **Create the skill from the package.**
   - With the ASK CLI: `npm install -g ask-cli`, `ask configure`, then from `alexa/` run `ask deploy` (it reads
     `skill-package/`), or
   - In the console: Create Skill, name "Arise To Do", Custom model, "Provision your own" backend, then in Build ›
     Interaction Model › JSON Editor paste `skill-package/interactionModels/custom/en-US.json`, Save, Build.
3. **Endpoint.** Build › Endpoint › HTTPS: `https://arisetodo.com/api/alexa`, certificate: "My development endpoint
   has a certificate from a trusted certificate authority". Copy the **Skill ID** shown at the top (amzn1.ask.skill...).
4. **Make a client secret.** Any long random string, for example from `openssl rand -hex 32`. Keep it only in
   Render and in the Alexa console.
5. **Account linking.** Build › Account Linking, turn it on, "Auth Code Grant":
   - Web Authorization URI: `https://arisetodo.com/oauth/alexa/authorize`
   - Access Token URI: `https://arisetodo.com/oauth/alexa/token`
   - Client ID: `arise-alexa` (or any name, the same as `ALEXA_CLIENT_ID`)
   - Client Secret: the secret from step 4
   - Authentication Scheme: HTTP Basic (recommended)
   - Scope: `lists` (any one word; it isn't checked)
   - Default Access Token Expiration Time: leave empty (the server says 3600 seconds)
   - At the bottom Amazon lists its **Alexa Redirect URLs**. The three usual ones (pitangui.amazon.com,
     layla.amazon.com, alexa.amazon.co.jp, ending /api/skill/link/&lt;your vendor id&gt;) are already allowed. If it shows
     any other address, put it in `ALEXA_REDIRECT_URIS`.
6. **Render environment variables** (Dashboard › the web service › Environment), then redeploy:
   - `ALEXA_SKILL_ID` = the Skill ID from step 3
   - `ALEXA_CLIENT_ID` = the Client ID from step 5
   - `ALEXA_CLIENT_SECRET` = the secret from step 4
   - `ALEXA_REDIRECT_URIS` = only if step 5 showed extra redirect addresses (comma separated)
7. **Test.** In the Alexa app on your phone: More › Skills & Games › Your Skills › Dev › Arise To Do › Enable, and
   sign in (the page shows a code to type at arisetodo.com/tv, or use your email and password) and pick FamilyHub or
   LifeHub. Then in the console's Test tab (set to Development), or on your Echo, try:
   - "Alexa, ask arise to do to add milk to the list"
   - "Alexa, ask arise to do what's on my list" / "what's next"
   - "Alexa, tell arise to do to announce dinner's ready" (shows on your Kindle fridge screen)
   - "Alexa, tell arise to do I drank a bottle"
   - "Alexa, tell arise to do Ariana just peed"
   - "Alexa, ask arise to do to start a ten minute timer"
   - "Alexa, ask arise to do to run movie night"
8. **Certification.** Distribution tab: fill in the store listing (the text in `skill.json`), icons (108 and 512 px),
   the privacy policy `https://arisetodo.com/privacy/` and terms `https://arisetodo.com/terms/`, and testing
   instructions with a test account Amazon can sign in with. Then Certification › Submit. It usually takes a few days.

## Notes

- Every request is checked as Amazon requires (signature, certificate chain, 150-second timestamp, skill id). Requests
  that fail are answered 400 and logged as `[alexa] refused: ...`.
- Taking access away: disabling the skill in the Alexa app, or `POST /api/alexa/revoke` from the app (a settings
  button can use it).
- Alexa+ can use the same server later (Amazon's Alexa+ add-ons use the same OAuth account linking).
