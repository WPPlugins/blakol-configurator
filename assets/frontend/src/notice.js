/**
 * CSS-only entry for the notification styles.
 *
 * It exists so the build emits `frontend/build/notice.css` and its RTL copy.
 * The notification code lives in `Notifications.js`. `ScriptLoader` enqueues
 * the stylesheet; this script is never enqueued, so keep it import-only.
 */
import './notice.css';
