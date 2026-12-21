-- The admin settings page has stored enable_face_search and enable_drive_sync since
-- 0001, and nothing read them. Both are now hard gates in the event create route and
-- the Drive connect route, so a stored false would switch off a feature that works
-- today on the next deploy.
--
-- Both features are live, so this sets the untouched schema default (false/false) to
-- true once. If either column was already changed by an administrator, nothing is
-- touched: that value now takes effect, which is what the admin page always promised.
update public.platform_settings
set enable_face_search = true,
    enable_drive_sync = true
where id = 1
  and enable_face_search = false
  and enable_drive_sync = false;
