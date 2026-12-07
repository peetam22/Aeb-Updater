# Aeb Updater

Daily image updater for Torn player **aeb [3457222]**.

## Behaviour
- Reads `last_action.relative` from Torn API v1 profile selection.
- Replaces only the Last action value in the supplied screenshot template.
- Refreshes daily at **01:00 TCT (UTC)**.
- Serves the generated image at `/aeb-profile.png`.

## Required template image
Place the supplied screenshot at `assets/template.webp`. The WebP image should be the 708 × 531 profile screenshot used to calibrate the Last action overlay. The service will not start successfully until this file exists.

## Setup
1. Add `assets/template.webp` to the repository.
2. Deploy this repository to Railway.
3. Set the Railway variable `TORN_API_KEY` to a Torn API key permitted to request the `user` profile selection.
4. Railway runs `npm start`.

## Endpoints
- `/aeb-profile.png` — generated signature image
- `/health` — health and schedule
- `/update-now` — manually refresh the image

## Local development
- Node.js 20+
- `npm install`
- Copy `.env.example` to `.env` and set `TORN_API_KEY`
- `npm start`

Keep API keys in environment variables. Never commit `.env` or your API key.
