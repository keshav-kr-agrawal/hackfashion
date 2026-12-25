# Decisions the brief left open

**Polling is paced across the account.** The Clothsy errors page allows 600 polls a minute per
account. The Get try-on page and the SDK readme say 60. Six previews polled every 2.5 seconds
would need 144. The worker shares 55 a minute between whatever is in flight.

**A retry isn't always free, and the button says which.** Clothsy returns the original try-on for a
used key, so retrying a try-on that finished as `failed` needs a new key and a new credit (the first
was refunded). If the outcome is unknown, or only the download failed, the retry keeps the key and
costs nothing. Until then the credit stays on hold.

**The SDK's retries are off.** Each attempt has to check the spending switch, count against the
rate limit and leave an `api_call` row, so the engine does the retrying.

**The group link is view only.** The brief asks for a group link in 5.1 and rules one out for photos
in 5.2. Photos only come through each person's own link. The group link shows the board.

**Links can be copied again.** Tokens are derived from the row id and `APP_SECRET`, and only their
hash is stored.

**A photo goes to Clothsy when previews are made, not when it arrives.** Someone who changes their
mind before that never had their photo sent.

**A new photo deletes the old one's previews.** They were made from a photo the person replaced.

**A credit counts as spent once the try-on started,** even if the person is removed before it lands.

**One retention window: 30 days** for photos and previews. It is written into the consent text, so
changing it means publishing a new consent version. Order sheets keep names and sizes. The shop
link lasts 90 days.

**Order sheets are snapshots.** Editing a size later doesn't change an issued sheet. Removing a
person does take them out of it.

**The PDF comes from the browser's print dialog,** so `pdf_storage_key` from the data model is gone.

**Added to the data model:** `session`, `group_design`, `consent_text`, `engine_state`, password and
operator columns on `organizer`, an `expired` render status, and `source`/`replay_of` on `render`.
