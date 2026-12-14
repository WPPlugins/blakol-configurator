/**
 * CSS-only entry for the FORM layout styles.
 *
 * It exists so the build emits `frontend/build/layout.css` and its RTL copy.
 * `ScriptLoader` enqueues the stylesheet; this script is never enqueued, so
 * keep it import-only.
 */
import './answer-table.css';
import './layout.css';
