/*! GitTrack tracker — léger, sans cookie, sans dépendance.
 *  <script src=".../tracker.js" data-endpoint="https://xxx.supabase.co/functions/v1/track" defer></script>
 *  Options : data-respect-dnt (respecte Do Not Track) · data-allow-localhost (suit aussi localhost)
 *  Pour t'exclure toi-même : ouvre ton portfolio, console → GitTrack.ignoreMe()
 */
(function () {
  'use strict'
  var script = document.currentScript
  var endpoint = script && script.getAttribute('data-endpoint')
  if (!endpoint) return

  try { if (localStorage.getItem('gt_ignore') === '1') return } catch (e) {}
  if (script.hasAttribute('data-respect-dnt') && navigator.doNotTrack === '1') return
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname) && !script.hasAttribute('data-allow-localhost')) return

  window.GitTrack = {
    ignoreMe: function () { try { localStorage.setItem('gt_ignore', '1') } catch (e) {} },
    trackMe: function () { try { localStorage.removeItem('gt_ignore') } catch (e) {} }
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID()
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0
      return (c === 'x' ? r : (r & 3 | 8)).toString(16)
    })
  }

  var sid, isNewSession = false
  try {
    sid = sessionStorage.getItem('gt_sid')
    if (!sid) { sid = uuid(); sessionStorage.setItem('gt_sid', sid); isNewSession = true }
  } catch (e) { sid = uuid(); isNewSession = true }

  var visitId = null
  var lastPath = null
  var activeMs = 0
  var since = null
  var referrer = document.referrer || ''

  function startClock() { if (since === null && document.visibilityState === 'visible') since = Date.now() }
  function stopClock() { if (since !== null) { activeMs += Date.now() - since; since = null } }
  function seconds() { return Math.round((activeMs + (since !== null ? Date.now() - since : 0)) / 1000) }
  function currentPath() { return location.pathname + location.hash }

  function send(payload) {
    var body = JSON.stringify(payload)
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }))) return
    } catch (e) {}
    try {
      fetch(endpoint, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, mode: 'cors' }).catch(function () {})
    } catch (e) {}
  }

  function ping() {
    if (!visitId) return
    send({ type: 'ping', id: visitId, sid: sid, duration: seconds() })
  }

  function trackView() {
    var path = currentPath()
    if (path === lastPath) return
    ping()                                  // clôture la page précédente
    lastPath = path
    visitId = uuid()
    activeMs = 0; since = null; startClock()
    send({
      type: 'view', id: visitId, sid: sid, new_session: isNewSession,
      page: path, title: document.title, ref: referrer,
      lang: navigator.language, screen: screen.width + 'x' + screen.height
    })
    isNewSession = false
    referrer = ''                           // les navigations internes n'ont pas de provenance externe
  }

  // Navigation SPA (pushState / replaceState / hash)
  ['pushState', 'replaceState'].forEach(function (m) {
    var orig = history[m]
    history[m] = function () { var r = orig.apply(this, arguments); setTimeout(trackView, 0); return r }
  })
  window.addEventListener('popstate', trackView)
  window.addEventListener('hashchange', trackView)

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { stopClock(); ping() } else { startClock() }
  })
  window.addEventListener('pagehide', function () { stopClock(); ping() })
  setInterval(function () { if (document.visibilityState === 'visible') ping() }, 15000)

  trackView()
})()
