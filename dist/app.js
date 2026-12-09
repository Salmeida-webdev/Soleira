(function () {
  "use strict";

  const API_BASE = "https://soleira-api.adentra-demo.workers.dev";
  const DB_NAME = "soleira-offline-v1";
  const STORE_NAME = "snapshots";
  const pageContent = document.getElementById("page-content");
  const stateDefault = window.SoleiraData.makeSeed();
  let state = stateDefault;
  let currentPage = "dashboard";
  let selectedRole = "organizer";
  let activeUser = null;
  let simulateOffline = localStorage.getItem("soleira-simulate-offline") === "true";
  let deferredInstallPrompt = null;
  let cameraStream = null;
  let cameraTimer = null;
  let cameraBusy = false;
  let participantFilters = { search: "", event: "all", type: "all", status: "all" };
  let historyFilters = { search: "", event: "all", type: "all", status: "all" };
  let lastLookupResult = null;
  let syncing = false;

  const iconNames = new Set([
    "add", "camera", "cameraSwitch", "checkin", "clock", "close", "conflict", "copy", "credential", "dashboard", "download", "edit", "error", "event", "expand", "export", "filter", "history", "info", "more", "offline", "organization", "participant", "people", "print", "refresh", "scan", "search", "success", "sync", "team", "ticket", "venue", "warning"
  ]);

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }
  function icon(name, className) {
    if (!iconNames.has(name)) return "";
    const variant = className && className.split(/\s+/).includes("on-dark") ? "on-dark/" : "";
    return '<img class="soleira-icon' + (className ? " " + className : "") + '" src="./images/icons-raster/' + variant + name + '.png" alt="" aria-hidden="true" />';
  }
  function initials(name) {
    return String(name || "?").trim().split(/\s+/).slice(0, 2).map(function (part) { return part[0] || ""; }).join("").toUpperCase();
  }
  function localDate(date, options) {
    if (!date) return "—";
    const input = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date + "T12:00:00" : date;
    return new Intl.DateTimeFormat("pt-BR", options || { day: "2-digit", month: "short" }).format(new Date(input));
  }
  function localTime(date) {
    if (!date) return "—";
    return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(date));
  }
  function fullDate(date) {
    if (!date) return "";
    return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(date));
  }
  function getEvent(id) { return state.events.find(function (event) { return event.id === id; }); }
  function getParticipant(id) { return state.participants.find(function (person) { return person.id === id; }); }
  function getStatus(person) {
    if (!person) return "invalid";
    if (person.ticketStatus === "cancelled") return "cancelled";
    if (person.checkedInAt) return "used";
    return "valid";
  }
  function statusLabel(status) {
    return { valid: "Liberado", used: "Já utilizado", cancelled: "Cancelado", invalid: "Inválido", pending: "Aguardando sincronização", conflict: "Conflito de sincronização" }[status] || status;
  }
  function statusChip(person) {
    const status = getStatus(person);
    const statusIcon = status === "valid" ? "success" : status === "used" ? "clock" : "error";
    return '<span class="status-chip ' + (status === "used" ? "used" : status === "cancelled" ? "cancelled" : "") + '">' + icon(statusIcon) + '<span>' + esc(statusLabel(status)) + "</span></span>";
  }
  function isOffline() { return simulateOffline || !navigator.onLine; }
  function getPendingCount() { return state.queue.filter(function (item) { return item.status === "pending"; }).length; }

  function openLocalDB() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB indisponível"));
    return new Promise(function (resolve, reject) {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error("Falha ao abrir armazenamento local")); };
    });
  }
  async function loadSnapshot() {
    try {
      const db = await openLocalDB();
      const saved = await new Promise(function (resolve, reject) {
        const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get("main");
        request.onsuccess = function () { resolve(request.result && request.result.state); };
        request.onerror = function () { reject(request.error); };
      });
      db.close();
      if (saved && Array.isArray(saved.events) && Array.isArray(saved.participants)) return saved;
    } catch (error) {
      try {
        const saved = JSON.parse(localStorage.getItem("soleira-fallback-state") || "null");
        if (saved && Array.isArray(saved.participants)) return saved;
      } catch (_) {}
    }
    return null;
  }
  async function persist() {
    try {
      const db = await openLocalDB();
      await new Promise(function (resolve, reject) {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        transaction.objectStore(STORE_NAME).put({ id: "main", state: state });
        transaction.oncomplete = resolve;
        transaction.onerror = function () { reject(transaction.error); };
        transaction.onabort = function () { reject(transaction.error); };
      });
      db.close();
    } catch (error) {
      try { localStorage.setItem("soleira-fallback-state", JSON.stringify(state)); } catch (_) {}
    }
  }

  async function api(path, method, body) {
    const response = await fetch(API_BASE + path, {
      method: method || "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      const error = new Error(data.message || "A solicitação não foi concluída.");
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function mergeServerData(remote) {
    if (!remote || !Array.isArray(remote.participants)) return;
    const pending = state.queue.filter(function (item) { return item.status === "pending"; });
    const pendingCodes = new Set(pending.filter(function (item) { return item.type === "checkin"; }).map(function (item) { return item.code; }));
    const pendingParticipantIds = new Set(pending.filter(function (item) { return item.type === "participant"; }).map(function (item) { return item.participant && item.participant.id; }));
    const localById = new Map(state.participants.map(function (person) { return [person.id, person]; }));
    const remoteIds = new Set(remote.participants.map(function (person) { return person.id; }));
    const merged = remote.participants.map(function (person) {
      const local = localById.get(person.id);
      if (local && (pendingCodes.has(local.code) || pendingParticipantIds.has(local.id))) return Object.assign({}, person, local);
      return person;
    });
    state.participants.forEach(function (person) {
      if (!remoteIds.has(person.id) && pendingParticipantIds.has(person.id)) merged.push(person);
    });
    state.events = Array.isArray(remote.events) && remote.events.length ? remote.events : state.events;
    state.participants = merged;
    const remoteHistory = Array.isArray(remote.checkins) ? remote.checkins : [];
    const localPendingHistory = state.history.filter(function (entry) { return pendingCodes.has(entry.code); });
    const historyById = new Map();
    remoteHistory.concat(localPendingHistory).forEach(function (entry) { historyById.set(entry.opId || entry.id, entry); });
    state.history = Array.from(historyById.values()).sort(function (a, b) { return new Date(b.checkedInAt) - new Date(a.checkedInAt); });
    state.lastHydratedAt = new Date().toISOString();
  }

  async function refreshFromServer(silent) {
    if (isOffline()) return false;
    try {
      const data = await api("/api/bootstrap");
      mergeServerData(data);
      await persist();
      updateConnection();
      if (!silent) toast("Dados atualizados", "A lista foi conferida com a base da operação.");
      return true;
    } catch (error) {
      updateConnection();
      if (!silent) toast("Modo local ativo", "A base não respondeu. A operação continua neste aparelho e pode ser sincronizada depois.", "warning");
      return false;
    }
  }

  function startDemo() {
    const name = document.getElementById("demo-user").value.trim() || (selectedRole === "organizer" ? "Marina Costa" : "Rafael Lima");
    activeUser = { name: name, role: selectedRole };
    localStorage.setItem("soleira-demo-user", JSON.stringify(activeUser));
    showApp();
    persist();
    refreshFromServer(true).then(function () { if (!isOffline()) syncQueue(true); });
  }
  function showLogin() {
    stopCamera();
    document.getElementById("app-view").hidden = true;
    document.getElementById("landing-view").hidden = true;
    document.getElementById("login-view").hidden = false;
  }
  function showLanding() {
    stopCamera();
    document.getElementById("app-view").hidden = true;
    document.getElementById("login-view").hidden = true;
    document.getElementById("landing-view").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function openDemo(role) {
    if (role) {
      selectedRole = role;
      document.querySelectorAll(".role-card").forEach(function (card) { card.classList.toggle("selected", card.dataset.role === role); });
      document.getElementById("demo-user").value = role === "organizer" ? "Marina Costa" : "Rafael Lima";
    }
    showLogin();
  }
  function showApp() {
    if (!activeUser) return showLogin();
    document.getElementById("landing-view").hidden = true;
    document.getElementById("login-view").hidden = true;
    document.getElementById("app-view").hidden = false;
    document.getElementById("sidebar-user-name").textContent = activeUser.name;
    document.getElementById("sidebar-user-role").textContent = activeUser.role === "organizer" ? "Organização" : "Equipe de entrada";
    document.getElementById("user-avatar").textContent = initials(activeUser.name);
    document.getElementById("top-avatar").textContent = initials(activeUser.name);
    document.getElementById("top-name").textContent = activeUser.name.split(/\s+/)[0];
    document.querySelectorAll(".organizer-only").forEach(function (element) {
      element.hidden = activeUser.role !== "organizer";
    });
    updateConnection();
    render();
    registerServiceWorker();
  }

  function setPage(page) {
    if (page === "participants" && activeUser.role !== "organizer") page = "dashboard";
    stopCamera();
    currentPage = page;
    document.querySelectorAll("[data-page]").forEach(function (button) {
      button.classList.toggle("active", button.dataset.page === page);
    });
    const titles = { dashboard: "Visão geral", checkin: "Check-in", participants: "Participantes", history: "Histórico", queue: "Fila offline" };
    document.getElementById("page-title").textContent = titles[page] || "Visão geral";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function updateConnection() {
    const pill = document.getElementById("connection-status");
    const button = document.getElementById("simulate-offline");
    const label = pill.querySelector("span:last-child");
    pill.classList.toggle("offline", isOffline());
    label.textContent = simulateOffline ? "Offline · teste" : navigator.onLine ? "Conectado" : "Sem conexão";
    button.classList.toggle("is-on", simulateOffline);
    button.setAttribute("aria-pressed", String(simulateOffline));
    button.innerHTML = icon("offline") + '<span>' + (simulateOffline ? "Sair do offline" : "Simular offline") + "</span>";
    const count = getPendingCount();
    ["queue-nav-count", "mobile-queue-count"].forEach(function (id) {
      const badge = document.getElementById(id);
      badge.hidden = count < 1;
      badge.textContent = String(count);
    });
  }
  function toggleOffline() {
    simulateOffline = !simulateOffline;
    localStorage.setItem("soleira-simulate-offline", String(simulateOffline));
    updateConnection();
    if (!simulateOffline) {
      toast("Conexão restabelecida", "Conferindo os registros e concluindo a sincronização pendente.");
      refreshFromServer(true).then(syncQueue);
    } else {
      toast("Modo offline ativado", "Novas entradas ficam salvas neste aparelho até você sincronizar.", "warning");
    }
    if (currentPage === "queue") renderQueue();
  }

  function pageHeading(title, subtitle, action) {
    return '<div class="page-heading"><div><p class="section-overline">SOLEIRA / ' + esc(currentLabel()) + '</p><h1>' + title + '</h1><p>' + subtitle + '</p></div>' + (action || "") + "</div>";
  }
  function currentLabel() {
    return { dashboard: "OPERAÇÃO", checkin: "VALIDAÇÃO", participants: "INSCRITOS", history: "REGISTROS", queue: "SINCRONIZAÇÃO" }[currentPage] || "OPERAÇÃO";
  }
  function render() {
    if (!activeUser || document.getElementById("app-view").hidden) return;
    updateConnection();
    if (currentPage === "dashboard") renderDashboard();
    else if (currentPage === "checkin") renderCheckin();
    else if (currentPage === "participants") renderParticipants();
    else if (currentPage === "history") renderHistory();
    else renderQueue();
  }

  function renderDashboard() {
    const active = state.participants.filter(function (person) { return person.ticketStatus !== "cancelled"; });
    const checked = active.filter(function (person) { return Boolean(person.checkedInAt); }).length;
    const capacity = state.events.reduce(function (total, event) { return total + Number(event.capacity || 0); }, 0);
    const upcoming = state.events.slice().sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    const featured = upcoming[0] || state.events[0];
    const activeEventCount = state.events.filter(function (event) {
      return state.participants.some(function (person) { return person.eventId === event.id; });
    }).length;
    const eventCards = upcoming.filter(function (event) { return event.id !== featured.id; }).slice(0, 3).map(eventCard).join("");
    const recent = state.history.slice().sort(function (a, b) { return new Date(b.checkedInAt) - new Date(a.checkedInAt); }).slice(0, 5);
    const activity = recent.length ? recent.map(activityItem).join("") : '<div class="empty-state">Ainda não há entradas confirmadas.</div>';
    pageContent.innerHTML = pageHeading("Bom dia, " + esc(activeUser.name.split(/\s+/)[0]) + ".", "Acompanhe as entradas e prepare a equipe para o próximo encontro.", '<div class="heading-actions"><button class="button button-secondary" data-action="refresh" type="button">' + icon("refresh") + ' Atualizar dados</button></div>') +
      '<section class="dashboard-hero"><div class="hero-copy"><p class="hero-eyebrow"><i></i> PRÓXIMO EVENTO · ' + esc(localDate(featured.date, { day: "2-digit", month: "short" }).toUpperCase()) + '</p><h2>' + esc(featured.name) + '<br /><em>' + esc(featured.category) + '</em></h2><p>' + esc(featured.description) + '</p><div class="hero-actions"><button class="button" data-action="open-checkin" data-event="' + esc(featured.id) + '" type="button">' + icon("checkin") + ' Abrir check-in</button><button class="hero-link" data-action="open-event" data-event="' + esc(featured.id) + '" type="button">' + icon("event", "on-dark") + ' Ver detalhes do evento</button></div></div><div class="hero-art"><img src="./images/events/' + esc(featured.image) + '" alt="" /><span class="hero-index">01 / 0' + state.events.length + '</span></div></section>' +
      '<section class="stats-grid" aria-label="Indicadores da operação">' +
        statCard("Ingressos emitidos", String(state.participants.length), "credential", "Em " + state.events.length + " eventos") +
        statCard("Entradas confirmadas", String(checked), "checkin", active.length ? Math.round(checked / active.length * 100) + "% dos ingressos válidos" : "Sem ingressos ativos") +
        statCard("Aguardando entrada", String(Math.max(0, active.length - checked)), "clock", "Prontos para validação") +
        statCard("Vagas disponíveis", String(Math.max(0, capacity - active.length)), "venue", "Capacidade dos eventos") +
      '</section><div class="content-grid"><section id="dashboard-events" class="surface-card"><div class="card-heading"><div><h3>Eventos da operação</h3><p>' + activeEventCount + ' encontros com inscrições abertas</p></div><button class="text-button" data-action="view-all-events" type="button">Ver participantes</button></div><div class="event-grid">' + eventCards + '</div></section>' +
      '<section class="surface-card"><div class="card-heading"><div><h3>Atividade recente</h3><p>Últimas entradas registradas</p></div><button class="text-button" data-page="history" type="button">Histórico</button></div><div class="activity-list">' + activity + '</div></section></div>';
  }
  function statCard(title, value, iconName, note) {
    const page = { credential: "participants", checkin: "history", clock: "checkin" }[iconName];
    const interaction = page ? 'data-page="' + page + '"' : 'data-action="scroll-events"';
    const iconVariant = iconName === "checkin" ? "on-dark" : "";
    return '<article class="stat-card" role="button" tabindex="0" aria-label="Ver ' + esc(title.toLowerCase()) + '" ' + interaction + '><div class="stat-top"><span>' + esc(title) + '</span><span class="stat-icon">' + icon(iconName, iconVariant) + '</span></div><div class="stat-number">' + esc(value) + '<small>total</small></div><div class="stat-foot">' + esc(note) + '</div><span class="stat-action-hint">Abrir detalhe</span></article>';
  }
  function eventCard(event) {
    const attendees = state.participants.filter(function (person) { return person.eventId === event.id && person.ticketStatus !== "cancelled"; }).length;
    const used = state.participants.filter(function (person) { return person.eventId === event.id && person.checkedInAt; }).length;
    const progress = event.capacity ? Math.min(100, Math.round(attendees / event.capacity * 100)) : 0;
    return '<article class="event-card" data-action="open-checkin" data-event="' + esc(event.id) + '" tabindex="0" role="button" aria-label="Abrir check-in de ' + esc(event.name) + '">' +
      '<div class="event-cover"><img loading="lazy" src="./images/events/' + esc(event.image) + '" alt="' + esc(event.category) + ' — ' + esc(event.name) + '" /><span class="event-tag">' + esc(event.tag) + '</span></div>' +
      '<div class="event-body"><div class="event-date">' + esc(localDate(event.date, { day: "2-digit", month: "short" }).toUpperCase()) + ' · ' + esc(event.time) + '</div><h4>' + esc(event.name) + '</h4><div class="event-location">' + esc(event.venue) + ' · ' + esc(event.city.split(" · ")[0]) + '</div><div class="event-progress"><div class="progress-label"><span>' + attendees + ' inscritos · ' + used + ' entradas</span><strong>' + progress + '%</strong></div><div class="progress-track"><span style="width:' + progress + '%"></span></div></div></div></article>';
  }
  function activityItem(entry) {
    const savedPerson = getParticipant(entry.participantId);
    const person = savedPerson || { name: entry.personName || "Participante", eventId: entry.eventId };
    const event = getEvent(entry.eventId);
    const offlineClass = entry.source === "offline" ? " activity-symbol-offline" : "";
    return '<button class="activity-item" type="button"' + (savedPerson ? ' data-action="credential" data-id="' + esc(savedPerson.id) + '"' : ' data-page="history"') + '><span class="activity-symbol' + offlineClass + '">' + icon(entry.source === "offline" ? "offline" : "success") + '</span><span class="activity-copy"><strong>' + esc(person.name) + '</strong><small>' + esc(event ? event.name : "Evento") + ' · ' + esc(entry.userName || "Equipe") + '</small></span><time class="activity-time">' + esc(localTime(entry.checkedInAt)) + '</time></button>';
  }

  function renderCheckin() {
    const eventOptions = state.events.map(function (event) {
      return '<option value="' + esc(event.id) + '"' + (event.id === state.activeEventId ? " selected" : "") + '>' + esc(event.name) + '</option>';
    }).join("");
    const recent = state.history.slice().sort(function (a, b) { return new Date(b.checkedInAt) - new Date(a.checkedInAt); }).slice(0, 4);
    const recentHtml = recent.length ? recent.map(activityItem).join("") : '<div class="empty-state">As entradas confirmadas aparecem aqui.</div>';
    pageContent.innerHTML = pageHeading("Valide cada credencial.", "Leia um QR code com a câmera ou consulte o código individual do ingresso.", "") +
      '<div class="checkin-layout"><section class="scanner-card"><div class="scanner-top"><div><h2>Leitura pela câmera</h2><p>Enquadre o QR code da credencial para consultar o ingresso.</p></div><select class="event-select" id="scan-event" aria-label="Selecionar evento">' + eventOptions + '</select></div>' +
      '<div class="camera-frame" id="camera-frame"><div class="camera-placeholder"><span class="camera-icon">' + icon("camera", "on-dark") + '</span><strong>Leitura pronta</strong><p>Inicie a câmera para ler o QR code. Se a câmera não estiver disponível, use o código abaixo.</p><button class="button" id="start-camera" type="button">' + icon("camera") + ' Ativar câmera</button></div></div>' +
      '<div class="scanner-controls"><button class="button button-secondary" id="stop-camera" type="button" hidden>Parar câmera</button><button class="button button-quiet" id="switch-camera" type="button" hidden>' + icon("cameraSwitch") + ' Trocar câmera</button><span class="scanner-hint">A câmera funciona em conexão segura e após autorização do navegador.</span></div>' +
      '<div id="validation-output"></div></section>' +
      '<div><section class="manual-entry"><h3>Buscar credencial</h3><p>Digite o código que aparece no ingresso ou procure pelo nome.</p><form id="manual-search-form"><div class="manual-input-row"><input id="manual-code" autocomplete="off" spellcheck="false" placeholder="Ex.: SOL-MAR-001" aria-label="Código ou nome da pessoa" /><button class="button button-primary" type="submit">' + icon("search") + ' Consultar</button></div></form><div class="manual-tip"><span>' + icon("info") + '</span><span>Consultar não confirma a entrada. Você revisa os dados antes de liberar.</span></div></section><section class="recent-checkins"><div class="card-heading"><div><h3>Últimas entradas</h3><p>Registradas nesta operação</p></div><button class="text-button" data-page="history" type="button">Ver tudo</button></div><div class="activity-list">' + recentHtml + '</div></section></div></div>';
    document.getElementById("scan-event").addEventListener("change", function () { state.activeEventId = this.value; persist(); });
    document.getElementById("manual-search-form").addEventListener("submit", function (event) {
      event.preventDefault();
      lookupCredential(document.getElementById("manual-code").value, false);
    });
    document.getElementById("start-camera").addEventListener("click", startCamera);
    document.getElementById("stop-camera").addEventListener("click", stopCamera);
    document.getElementById("switch-camera").addEventListener("click", function () {
      const next = cameraFacing === "environment" ? "user" : "environment";
      stopCamera();
      cameraFacing = next;
      startCamera();
    });
    const selected = getEvent(state.activeEventId);
    if (selected && !document.getElementById("scan-event").value) document.getElementById("scan-event").value = selected.id;
    if (lastLookupResult) showLookup(lastLookupResult);
  }

  let cameraFacing = "environment";
  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("Câmera indisponível", "Este navegador não oferece acesso à câmera. Digite o código do ingresso.", "warning");
      return;
    }
    if (!("BarcodeDetector" in window)) {
      toast("Leitura automática indisponível", "O navegador não reconhece QR codes pela câmera. Use o campo de código manual.", "warning");
      return;
    }
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats();
      const formats = supported.includes("qr_code") ? ["qr_code"] : supported.slice(0, 1);
      if (!formats.length) throw new Error("Este navegador não reconhece formatos de código compatíveis.");
      const detector = new window.BarcodeDetector({ formats: formats });
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: cameraFacing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      const frame = document.getElementById("camera-frame");
      frame.innerHTML = '<video id="camera-video" autoplay muted playsinline></video><div class="scan-overlay"><div class="scan-window"></div></div>';
      const video = document.getElementById("camera-video");
      video.srcObject = cameraStream;
      await video.play();
      document.getElementById("stop-camera").hidden = false;
      document.getElementById("switch-camera").hidden = false;
      document.getElementById("start-camera").hidden = true;
      cameraTimer = window.setInterval(async function () {
        if (cameraBusy || !video.videoWidth) return;
        cameraBusy = true;
        try {
          const codes = await detector.detect(video);
          if (codes && codes.length) {
            stopCamera();
            await lookupCredential(codes[0].rawValue, true);
          }
        } catch (_) {
          /* A single blurry frame is normal while the camera is moving. */
        } finally { cameraBusy = false; }
      }, 300);
    } catch (error) {
      stopCamera();
      const message = error && error.name === "NotAllowedError" ? "A permissão da câmera foi negada. Libere o acesso no navegador ou digite o código manualmente." : (error.message || "Confira as permissões da câmera e tente novamente.");
      toast("Não foi possível abrir a câmera", message, "warning");
    }
  }
  function stopCamera() {
    if (cameraTimer) window.clearInterval(cameraTimer);
    cameraTimer = null;
    if (cameraStream) cameraStream.getTracks().forEach(function (track) { track.stop(); });
    cameraStream = null;
    cameraBusy = false;
    const frame = document.getElementById("camera-frame");
    if (frame && currentPage === "checkin") {
      frame.innerHTML = '<div class="camera-placeholder"><span class="camera-icon">' + icon("camera", "on-dark") + '</span><strong>Leitura pronta</strong><p>Inicie a câmera para ler o QR code. Se a câmera não estiver disponível, use o código abaixo.</p><button class="button" id="start-camera" type="button">' + icon("camera") + ' Ativar câmera</button></div>';
      const start = document.getElementById("start-camera");
      if (start) start.addEventListener("click", startCamera);
      const stop = document.getElementById("stop-camera");
      const swap = document.getElementById("switch-camera");
      if (stop) stop.hidden = true;
      if (swap) swap.hidden = true;
    }
  }
  function normalizeCode(raw) {
    let value = String(raw || "").trim();
    try {
      if (/^https?:\/\//i.test(value)) {
        const url = new URL(value);
        value = url.searchParams.get("code") || url.pathname.split("/").filter(Boolean).pop() || value;
      }
    } catch (_) {}
    if (value.includes("|")) value = value.split("|").pop();
    return value.replace(/\s+/g, "").toUpperCase();
  }
  async function lookupCredential(raw, autoConfirm) {
    const query = normalizeCode(raw);
    const eventId = state.activeEventId;
    const exact = state.participants.find(function (person) { return normalizeCode(person.code) === query; });
    let matches = exact ? [exact] : [];
    if (!matches.length && query.length > 1) {
      const search = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      matches = state.participants.filter(function (person) {
        const eventMatch = !eventId || person.eventId === eventId;
        const nameMatch = String(person.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(search);
        const emailMatch = String(person.email || "").toLowerCase().includes(search);
        return eventMatch && (nameMatch || emailMatch);
      });
    }
    if (!matches.length) {
      lastLookupResult = { kind: "invalid", query: query };
      showLookup(lastLookupResult);
      if (autoConfirm) toast("Código não localizado", "Confira se o QR code pertence a um ingresso cadastrado.", "error");
      return;
    }
    if (matches.length > 1 && !exact) {
      lastLookupResult = { kind: "matches", matches: matches };
      showLookup(lastLookupResult);
      return;
    }
    const person = matches[0];
    if (person.ticketStatus === "cancelled") {
      lastLookupResult = { kind: "cancelled", participant: person };
      showLookup(lastLookupResult);
      if (autoConfirm) toast("Entrada bloqueada", "Este ingresso foi cancelado.", "error");
      return;
    }
    if (person.checkedInAt) {
      lastLookupResult = { kind: "used", participant: person };
      showLookup(lastLookupResult);
      if (autoConfirm) toast("Ingresso já utilizado", "A entrada foi registrada às " + localTime(person.checkedInAt) + ".", "warning");
      return;
    }
    if (autoConfirm) {
      await confirmCheckin(person);
      return;
    }
    lastLookupResult = { kind: "ready", participant: person };
    showLookup(lastLookupResult);
  }
  function showLookup(result) {
    const output = document.getElementById("validation-output");
    if (!output) return;
    if (result.kind === "success" || result.kind === "success-offline") {
      showSuccess(result, false);
      return;
    }
    if (result.kind === "matches") {
      output.innerHTML = '<div class="lookup-matches"><div class="card-heading"><div><h3>Mais de uma pessoa</h3><p>Escolha a credencial que deseja conferir.</p></div></div><div class="participant-grid">' + result.matches.map(function (person) {
        return '<article class="participant-card"><div class="participant-card-top"><span class="person-avatar">' + esc(initials(person.name)) + '</span><div class="participant-main"><strong>' + esc(person.name) + '</strong><small>' + esc((getEvent(person.eventId) || {}).name || "Evento") + '</small></div></div><div class="credential-strip"><code class="credential-code">' + esc(person.code) + '</code>' + statusChip(person) + '</div><div class="card-foot"><button class="button button-secondary" data-action="lookup-id" data-id="' + esc(person.id) + '" type="button">' + icon("credential") + ' Conferir ingresso</button></div></article>';
      }).join("") + '</div></div>';
      return;
    }
    if (result.kind === "invalid") {
      output.innerHTML = validationCard("invalid", "Código inválido", "Não encontramos uma credencial com o código “" + result.query + "”. Confira os caracteres e tente de novo.", null, null);
      return;
    }
    const person = result.participant;
    const event = getEvent(person.eventId);
    if (result.kind === "ready") {
      output.innerHTML = '<div class="validation-result"><div class="result-top"><span class="result-symbol">' + icon("success", "on-dark") + '</span><div class="result-copy"><strong>Ingresso liberado</strong><p>' + esc(person.name) + ' · ' + esc(person.ticketType) + '</p></div></div><div class="result-detail"><span>' + esc(event ? event.name : "Evento") + '</span><code>' + esc(person.code) + '</code></div><div class="card-foot"><button class="button button-primary" data-action="confirm-checkin" data-id="' + esc(person.id) + '" type="button">' + icon("checkin") + ' Confirmar entrada</button><button class="button button-quiet" data-action="credential" data-id="' + esc(person.id) + '" type="button">' + icon("ticket") + ' Ver credencial</button></div></div>';
      return;
    }
    if (result.kind === "used") {
      output.innerHTML = validationCard("used", "Ingresso já utilizado", person.name + " já entrou às " + localTime(person.checkedInAt) + ", validado por " + (person.checkedInBy || "equipe") + ". Uma segunda entrada foi bloqueada.", person, event);
      return;
    }
    output.innerHTML = validationCard("cancelled", "Ingresso cancelado", "Esta credencial foi cancelada. A entrada não pode ser liberada.", person, event);
  }
  function validationCard(kind, title, message, person, event) {
    return '<div class="validation-result is-' + kind + '"><div class="result-top"><span class="result-symbol">' + icon(kind === "used" ? "refresh" : "error", "on-dark") + '</span><div class="result-copy"><strong>' + esc(title) + '</strong><p>' + esc(message) + '</p></div></div>' +
      (person ? '<div class="result-detail"><span>' + esc(event ? event.name : "Evento") + ' · ' + esc(person.ticketType) + '</span><code>' + esc(person.code) + '</code></div>' : "") + '</div>';
  }
  function replaceParticipant(updated) {
    if (!updated) return;
    const index = state.participants.findIndex(function (person) { return person.id === updated.id; });
    if (index < 0) state.participants.push(updated);
    else state.participants[index] = Object.assign({}, state.participants[index], updated);
  }
  function addHistory(entry) {
    const exists = state.history.some(function (item) { return (item.opId || item.id) === (entry.opId || entry.id); });
    if (!exists) state.history.unshift(entry);
    state.history.sort(function (a, b) { return new Date(b.checkedInAt) - new Date(a.checkedInAt); });
  }
  async function confirmCheckin(person) {
    const opId = "op-" + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2, 8));
    const checkedInAt = new Date().toISOString();
    const body = { opId: opId, participantId: person.id, code: person.code, userName: activeUser.name, checkedInAt: checkedInAt, source: isOffline() ? "offline" : "online" };
    if (!isOffline()) {
      try {
        const result = await api("/api/checkin", "POST", body);
        if (result.state === "used" || result.state === "cancelled" || result.state === "invalid") {
          if (result.participant) replaceParticipant(result.participant);
          const kind = result.state === "used" ? "used" : result.state === "cancelled" ? "cancelled" : "invalid";
          lastLookupResult = { kind: kind, participant: result.participant || person, query: person.code };
          await persist();
          showLookup(lastLookupResult);
          toast(statusLabel(kind), result.message || "A entrada não foi liberada.", kind === "used" ? "warning" : "error");
          return;
        }
        replaceParticipant(result.participant || Object.assign({}, person, { checkedInAt: checkedInAt, checkedInBy: activeUser.name }));
        const checkin = result.checkin || Object.assign({}, body, { eventId: person.eventId, ticketType: person.ticketType, id: opId });
        addHistory(checkin);
        state.queue = state.queue.filter(function (item) { return item.opId !== opId; });
        lastLookupResult = { kind: "success", participant: getParticipant(person.id), checkin: checkin };
        await persist();
        showSuccess(lastLookupResult);
        return;
      } catch (error) {
        if (error && error.status === 409 && error.data) {
          if (error.data.participant) replaceParticipant(error.data.participant);
          const kind = error.data.state === "cancelled" ? "cancelled" : error.data.state === "invalid" ? "invalid" : "used";
          lastLookupResult = { kind: kind, participant: error.data.participant || person, query: person.code };
          await persist();
          showLookup(lastLookupResult);
          toast(statusLabel(kind), error.data.message || "A entrada não foi liberada.", kind === "used" ? "warning" : "error");
          return;
        }
      }
    }
    const local = getParticipant(person.id);
    if (!local || local.ticketStatus === "cancelled" || local.checkedInAt) {
      await lookupCredential(person.code, false);
      return;
    }
    local.checkedInAt = checkedInAt;
    local.checkedInBy = activeUser.name;
    local.lastOpId = opId;
    const queuedEntry = {
      id: opId, opId: opId, participantId: local.id, eventId: local.eventId, code: local.code,
      userName: activeUser.name, checkedInAt: checkedInAt, source: "offline", ticketType: local.ticketType
    };
    addHistory(queuedEntry);
    state.queue.push({ id: opId, opId: opId, type: "checkin", code: local.code, participantId: local.id, userName: activeUser.name, checkedInAt: checkedInAt, status: "pending", createdAt: checkedInAt });
    lastLookupResult = { kind: "success-offline", participant: local, checkin: queuedEntry };
    await persist();
    showSuccess(lastLookupResult);
  }
  function showSuccess(result, notify) {
    const person = result.participant;
    const event = getEvent(person.eventId);
    const queued = result.kind === "success-offline";
    const output = document.getElementById("validation-output");
    if (output) output.innerHTML = '<div class="validation-result"><div class="result-top"><span class="result-symbol">' + icon("success", "on-dark") + '</span><div class="result-copy"><strong>Entrada confirmada' + (queued ? " · salva offline" : "") + '</strong><p>' + esc(person.name) + ' foi liberado(a) para entrar.' + (queued ? " O registro ficou neste aparelho e aguarda sincronização." : "") + '</p></div></div><div class="result-detail"><span>' + esc(event ? event.name : "Evento") + ' · ' + esc(localTime(result.checkin.checkedInAt)) + '</span><code>' + esc(person.code) + '</code></div><div class="card-foot"><button class="button button-quiet" data-action="credential" data-id="' + esc(person.id) + '" type="button">' + icon("ticket") + ' Ver credencial</button></div></div>';
    if (notify !== false) toast(queued ? "Entrada salva sem internet" : "Entrada confirmada", queued ? "O registro permanece no aparelho; sincronize quando voltar a ficar online." : person.name + " foi liberado(a).", queued ? "warning" : "");
    updateConnection();
  }

  function renderParticipants() {
    const typeValues = Array.from(new Set(state.participants.map(function (person) { return person.ticketType; }))).sort();
    pageContent.innerHTML = pageHeading("Participantes e credenciais.", "Encontre inscrições, confira o status e emita códigos individuais.", '<div class="heading-actions"><button class="button button-primary" data-action="new-participant" type="button">' + icon("add") + ' Novo participante</button></div>') +
      '<section class="filter-bar"><label class="search-field"><span>' + icon("search") + '</span><input id="participant-search" value="' + esc(participantFilters.search) + '" placeholder="Buscar pessoa, e-mail ou código" aria-label="Buscar participante" /></label>' +
      '<select class="filter-select" id="participant-event-filter" aria-label="Filtrar por evento"><option value="all">Todos os eventos</option>' + state.events.map(function (event) { return '<option value="' + esc(event.id) + '"' + (participantFilters.event === event.id ? " selected" : "") + '>' + esc(event.name) + '</option>'; }).join("") + '</select>' +
      '<select class="filter-select" id="participant-type-filter" aria-label="Filtrar por tipo de ingresso"><option value="all">Todos os ingressos</option>' + typeValues.map(function (type) { return '<option value="' + esc(type) + '"' + (participantFilters.type === type ? " selected" : "") + '>' + esc(type) + '</option>'; }).join("") + '</select>' +
      '<select class="filter-select" id="participant-status-filter" aria-label="Filtrar por status"><option value="all">Todos os status</option><option value="valid"' + (participantFilters.status === "valid" ? " selected" : "") + '>Liberado</option><option value="used"' + (participantFilters.status === "used" ? " selected" : "") + '>Já utilizado</option><option value="cancelled"' + (participantFilters.status === "cancelled" ? " selected" : "") + '>Cancelado</option></select>' +
      '<span class="result-count" id="participant-result-count"></span></section><section id="participant-grid" class="participant-grid" aria-live="polite"></section>';
    updateParticipantCards();
  }
  function filteredParticipants() {
    const search = participantFilters.search.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    return state.participants.filter(function (person) {
      const event = getEvent(person.eventId);
      const words = [person.name, person.email, person.code, event && event.name].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      return (!search || words.includes(search)) &&
        (participantFilters.event === "all" || person.eventId === participantFilters.event) &&
        (participantFilters.type === "all" || person.ticketType === participantFilters.type) &&
        (participantFilters.status === "all" || getStatus(person) === participantFilters.status);
    }).sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); });
  }
  function updateParticipantCards() {
    const grid = document.getElementById("participant-grid");
    const count = document.getElementById("participant-result-count");
    if (!grid || !count) return;
    const list = filteredParticipants();
    count.textContent = list.length + (list.length === 1 ? " pessoa" : " pessoas");
    grid.innerHTML = list.length ? list.map(participantCard).join("") : '<div class="surface-card empty-state" style="grid-column:1/-1">Nenhum participante corresponde a esses filtros.</div>';
  }
  function participantCard(person) {
    const event = getEvent(person.eventId);
    const editable = activeUser && activeUser.role === "organizer";
    return '<article class="participant-card"><div class="participant-card-top"><span class="person-avatar">' + esc(initials(person.name)) + '</span><div class="participant-main"><strong>' + esc(person.name) + '</strong><small>' + esc(person.email || "E-mail não informado") + '</small></div>' + (editable ? '<button class="more-button" data-action="edit-participant" data-id="' + esc(person.id) + '" aria-label="Editar ' + esc(person.name) + '" type="button">' + icon("edit") + '</button>' : "") + '</div>' +
      '<div class="participant-event"><strong>' + esc(event ? event.name : "Evento não encontrado") + '</strong><small>' + esc(localDate(event && event.date, { day: "2-digit", month: "long" })) + (event ? " · " + esc(event.city) : "") + '</small></div>' +
      '<div class="credential-strip"><code class="credential-code">' + esc(person.code) + '</code>' + statusChip(person) + '</div>' +
      '<div class="card-foot"><span class="ticket-type">' + esc(person.ticketType) + '</span><button class="text-button" data-action="credential" data-id="' + esc(person.id) + '" type="button">Credencial</button></div></article>';
  }

  function renderHistory() {
    const types = Array.from(new Set(state.participants.map(function (person) { return person.ticketType; }))).sort();
    const eventOptions = state.events.map(function (event) { return '<option value="' + esc(event.id) + '"' + (historyFilters.event === event.id ? " selected" : "") + '>' + esc(event.name) + '</option>'; }).join("");
    const typeOptions = types.map(function (type) { return '<option value="' + esc(type) + '"' + (historyFilters.type === type ? " selected" : "") + '>' + esc(type) + '</option>'; }).join("");
    pageContent.innerHTML = pageHeading("Cada entrada, registrada.", "Veja quando a validação aconteceu e quem estava na equipe.", '<div class="heading-actions"><button class="button button-secondary" data-action="export-history" type="button">' + icon("export") + ' Exportar registros</button></div>') +
      '<section class="filter-bar"><label class="search-field"><span>' + icon("search") + '</span><input id="history-search" value="' + esc(historyFilters.search) + '" placeholder="Pessoa, código ou responsável" aria-label="Buscar no histórico" /></label>' +
      '<select class="filter-select" id="history-event-filter"><option value="all">Todos os eventos</option>' + eventOptions + '</select>' +
      '<select class="filter-select" id="history-type-filter"><option value="all">Todos os ingressos</option>' + typeOptions + '</select>' +
      '<select class="filter-select" id="history-status-filter"><option value="all">Todos os registros</option><option value="synced"' + (historyFilters.status === "synced" ? " selected" : "") + '>Sincronizados</option><option value="offline"' + (historyFilters.status === "offline" ? " selected" : "") + '>Feitos offline</option></select>' +
      '</section><div class="history-layout"><section id="history-timeline" class="timeline-card"></section><aside id="history-summary" class="filter-summary"></aside></div>';
    updateHistory();
  }
  function filteredHistory() {
    const query = historyFilters.search.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    return state.history.filter(function (entry) {
      const person = getParticipant(entry.participantId);
      const event = getEvent(entry.eventId);
      const words = [person && person.name, entry.personName, entry.code, entry.userName, event && event.name].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      return (!query || words.includes(query)) &&
        (historyFilters.event === "all" || entry.eventId === historyFilters.event) &&
        (historyFilters.type === "all" || (entry.ticketType || person && person.ticketType) === historyFilters.type) &&
        (historyFilters.status === "all" || (historyFilters.status === "offline" ? entry.source === "offline" : entry.source !== "offline"));
    }).sort(function (a, b) { return new Date(b.checkedInAt) - new Date(a.checkedInAt); });
  }
  function updateHistory() {
    const timeline = document.getElementById("history-timeline");
    const summary = document.getElementById("history-summary");
    if (!timeline || !summary) return;
    const entries = filteredHistory();
    const groups = new Map();
    entries.forEach(function (entry) {
      const key = localDate(entry.checkedInAt, { weekday: "long", day: "numeric", month: "long" });
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    });
    timeline.innerHTML = entries.length ? Array.from(groups.entries()).map(function (group) {
      return '<section class="timeline-day-group"><div class="timeline-day"><strong>' + esc(group[0]) + '</strong><span>' + group[1].length + (group[1].length === 1 ? " entrada" : " entradas") + '</span></div><div class="timeline-entry-grid">' + group[1].map(timelineEntry).join("") + '</div></section>';
    }).join("") : '<div class="empty-state">Nenhuma entrada corresponde aos filtros.</div>';
    const pending = getPendingCount();
    const offlineCount = entries.filter(function (entry) { return entry.source === "offline"; }).length;
    summary.innerHTML = '<h3>Resumo da operação</h3>' +
      summaryMetric("history", "Entradas no filtro", entries.length) +
      summaryMetric("offline", "Feitas sem conexão", offlineCount) +
      summaryMetric("sync", "Aguardando envio", pending) +
      summaryMetric("team", "Responsáveis distintos", new Set(entries.map(function (entry) { return entry.userName; })).size);
  }
  function summaryMetric(iconName, label, value) {
    return '<div class="summary-stat"><span class="summary-stat-icon">' + icon(iconName) + '</span><span class="summary-stat-label">' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>';
  }
  function timelineEntry(entry) {
    const person = getParticipant(entry.participantId);
    const event = getEvent(entry.eventId);
    const code = entry.code || person && person.code || "—";
    const isOfflineEntry = entry.source === "offline";
    return '<button class="timeline-entry" type="button"' + (person ? ' data-action="credential" data-id="' + esc(person.id) + '"' : ' disabled') + '><span class="timeline-card-top"><span class="timeline-dot">' + icon(isOfflineEntry ? "offline" : "success") + '</span><time class="timeline-time">' + esc(localTime(entry.checkedInAt)) + '</time><span class="status-chip ' + (isOfflineEntry ? "pending" : "") + '">' + icon(isOfflineEntry ? "sync" : "success") + '<span>' + (isOfflineEntry ? "Registrado offline" : "Sincronizado") + '</span></span></span><span class="timeline-content"><strong>' + esc(person ? person.name : entry.personName || "Participante") + '</strong><span class="timeline-event">' + esc(event ? event.name : "Evento") + '</span></span><span class="timeline-card-bottom"><code>' + esc(code) + '</code><span class="ticket-type">' + esc(entry.userName || "Equipe") + ' · ' + esc(entry.ticketType || person && person.ticketType || "Ingresso") + '</span></span></button>';
  }

  function renderQueue() {
    const pending = state.queue.filter(function (item) { return item.status === "pending"; });
    const conflicts = state.queue.filter(function (item) { return item.status === "conflict"; });
    const visible = pending.concat(conflicts).sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    pageContent.innerHTML = pageHeading("Registros no aparelho.", "Os check-ins sem internet ficam guardados aqui até a conexão voltar.", '') +
      '<section class="queue-banner"><div><p class="section-overline">SINCRONIZAÇÃO DA FILA</p><h2>' + (pending.length ? pending.length + (pending.length === 1 ? " registro aguardando envio" : " registros aguardando envio") : conflicts.length ? "A fila precisa de atenção" : "Tudo sincronizado por aqui") + '</h2><p>' + (isOffline() ? "A conexão está desligada. Os dados permanecem neste dispositivo." : "A fila será enviada para a base da operação no Cloudflare quando reconectar.") + '</p></div><div class="queue-number">' + pending.length + '</div></section>' +
      '<div class="heading-actions" style="justify-content:flex-end;margin-bottom:12px"><button class="button button-primary" data-action="sync-queue" type="button"' + (pending.length && !isOffline() && !syncing ? "" : " disabled") + '>' + icon("sync") + ' ' + (syncing ? "Enviando…" : "Sincronizar agora") + '</button></div>' +
      '<section class="queue-list">' + (visible.length ? visible.map(queueItem).join("") : '<div class="surface-card empty-state">Quando um check-in for feito offline, ele aparecerá nesta fila. Você pode ativar <strong>Simular offline</strong> no topo para experimentar.</div>') + '</section>' +
      '<div class="queue-help"><strong>Como funciona:</strong> o check-in é salvo no armazenamento local do navegador antes do envio. Ao reconectar, cada operação segue com um identificador único para evitar duplicidade. Se outra equipe já validou o mesmo ingresso, a fila informa o conflito e mantém o registro para revisão.</div>';
  }
  function queueItem(item) {
    const participant = getParticipant(item.participantId) || item.participant || {};
    const event = getEvent(participant.eventId || item.eventId);
    const conflict = item.status === "conflict";
    const code = item.code || participant.code || "—";
    const personName = participant.name || item.code || "Participante";
    const statusIcon = conflict ? "warning" : "sync";
    const detailCopy = conflict ? esc(item.message || "Este ingresso foi validado por outra operação. Confira o histórico antes de agir.") : "Registrado por " + esc(item.userName || activeUser.name) + " e guardado neste aparelho.";
    return '<details class="queue-item' + (conflict ? " is-conflict" : "") + '"><summary class="queue-item-summary"><span class="queue-item-icon">' + icon(conflict ? "conflict" : item.type === "participant" ? "participant" : "checkin") + '</span><span class="queue-item-body"><strong>' + esc(personName) + '</strong><small>' + esc(event ? event.name : "Evento") + ' · ' + esc(localTime(item.createdAt || item.checkedInAt)) + '</small></span><span class="status-chip ' + (conflict ? "cancelled" : "pending") + '">' + icon(statusIcon) + '<span>' + (conflict ? "Revisar" : "Pendente") + '</span></span><span class="queue-expand">' + icon("expand") + '</span></summary><div class="queue-item-details"><div><span class="queue-detail-label">CÓDIGO DA CREDENCIAL</span><code>' + esc(code) + '</code></div><p>' + detailCopy + '</p>' + (participant.id ? '<button class="button button-secondary" data-action="credential" data-id="' + esc(participant.id) + '" type="button">' + icon("credential") + ' Ver credencial</button>' : '') + '</div></details>';
  }

  async function syncQueue(silent) {
    if (syncing || isOffline()) return;
    const pending = state.queue.filter(function (item) { return item.status === "pending"; });
    if (!pending.length) {
      if (!silent) toast("Nenhum registro pendente", "Não há itens na fila para enviar.");
      render();
      return;
    }
    syncing = true;
    render();
    let synced = 0;
    for (const item of pending) {
      if (isOffline()) break;
      try {
        if (item.type === "participant") {
          await api("/api/participants", "POST", { participant: item.participant, userName: item.userName });
        } else {
          const result = await api("/api/checkin", "POST", {
            opId: item.opId, participantId: item.participantId, code: item.code,
            userName: item.userName, checkedInAt: item.checkedInAt, source: "offline"
          });
          if (result.state === "used" || result.state === "cancelled" || result.state === "invalid") {
            item.status = "conflict";
            item.message = result.message || statusLabel(result.state);
            if (result.participant) replaceParticipant(result.participant);
            continue;
          }
          if (result.participant) replaceParticipant(result.participant);
          if (result.checkin) addHistory(result.checkin);
        }
        state.queue = state.queue.filter(function (queued) { return queued.opId !== item.opId; });
        synced++;
      } catch (error) {
        if (error && error.status === 409 && error.data) {
          item.status = "conflict";
          item.message = error.data.message || "O ingresso foi validado por outra equipe.";
          if (error.data.participant) replaceParticipant(error.data.participant);
          continue;
        }
        break;
      }
    }
    syncing = false;
    await persist();
    updateConnection();
    render();
    if (!silent) {
      const conflictCount = state.queue.filter(function (item) { return item.status === "conflict"; }).length;
      toast(synced ? synced + " registro(s) sincronizado(s)" : "Sincronização não concluída", conflictCount ? conflictCount + " conflito(s) precisam de revisão." : (synced ? "Os registros já estão sincronizados." : "Confira a conexão e tente novamente."), conflictCount ? "warning" : synced ? "" : "error");
    }
  }

  function openParticipantDialog(id) {
    const dialog = document.getElementById("participant-dialog");
    const person = id ? getParticipant(id) : null;
    document.getElementById("participant-modal-title").textContent = person ? "Editar participante" : "Novo ingresso";
    document.getElementById("participant-id").value = person ? person.id : "";
    document.getElementById("participant-name").value = person ? person.name : "";
    document.getElementById("participant-email").value = person ? person.email || "" : "";
    document.getElementById("participant-event").innerHTML = state.events.map(function (event) {
      return '<option value="' + esc(event.id) + '"' + ((person ? person.eventId : state.activeEventId) === event.id ? " selected" : "") + '>' + esc(event.name) + '</option>';
    }).join("");
    const knownTypes = Array.from(new Set(["Pista", "Meia-entrada", "Área VIP", "Passaporte", "Convidado", "Inscrição geral"].concat(state.participants.map(function (p) { return p.ticketType; }))));
    document.getElementById("participant-ticket").innerHTML = knownTypes.map(function (type) { return '<option' + (person && person.ticketType === type ? " selected" : "") + '>' + esc(type) + '</option>'; }).join("");
    document.getElementById("participant-status").value = person ? person.ticketStatus : "valid";
    document.getElementById("participant-modal-hint").textContent = person ? "Código atual: " + person.code + ". O código individual não muda ao editar os dados." : "O código alfanumérico individual será gerado automaticamente ao salvar.";
    dialog.showModal();
    window.setTimeout(function () { document.getElementById("participant-name").focus(); }, 20);
  }
  async function saveParticipant(event) {
    event.preventDefault();
    const id = document.getElementById("participant-id").value;
    const existing = id ? getParticipant(id) : null;
    const eventId = document.getElementById("participant-event").value;
    const eventRecord = getEvent(eventId);
    const name = document.getElementById("participant-name").value.trim();
    if (!name || !eventRecord) return;
    const code = existing ? existing.code : "SOL-" + eventRecord.codePrefix + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
    const participant = {
      id: existing ? existing.id : "p-" + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now()),
      name: name,
      email: document.getElementById("participant-email").value.trim(),
      eventId: eventId,
      code: code,
      ticketType: document.getElementById("participant-ticket").value,
      ticketStatus: document.getElementById("participant-status").value,
      checkedInAt: existing ? existing.checkedInAt : null,
      checkedInBy: existing ? existing.checkedInBy : null,
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    replaceParticipant(participant);
    const dialog = document.getElementById("participant-dialog");
    dialog.close();
    if (isOffline()) {
      queueParticipant(participant);
      toast("Salvo neste aparelho", "A alteração de " + name + " aguarda sincronização.", "warning");
    } else {
      try {
        const result = await api("/api/participants", "POST", { participant: participant, userName: activeUser.name });
        if (result.participant) replaceParticipant(result.participant);
        toast(existing ? "Cadastro atualizado" : "Participante cadastrado", "A credencial " + code + " está pronta para consulta.");
      } catch (_) {
        queueParticipant(participant);
        toast("Salvo localmente", "A base não respondeu. A alteração ficou na fila para envio.", "warning");
      }
    }
    await persist();
    render();
  }
  function queueParticipant(participant) {
    const opId = "edit-" + participant.id + "-" + Date.now();
    state.queue.push({ id: opId, opId: opId, type: "participant", participant: participant, participantId: participant.id, code: participant.code, userName: activeUser.name, createdAt: new Date().toISOString(), status: "pending" });
  }

  function openCredential(id) {
    const person = getParticipant(id);
    if (!person) return;
    const event = getEvent(person.eventId);
    const status = getStatus(person);
    document.getElementById("credential-content").innerHTML =
      '<div class="credential-sheet"><div class="credential-top"><img src="./images/brand/soleira-logo.png" alt="Soleira" /><button class="modal-close" type="button" data-close-credential aria-label="Fechar">' + icon("close") + '</button></div><p class="eyebrow">CREDENCIAL INDIVIDUAL</p><h2>' + esc(person.name) + '</h2><p class="credential-event">' + esc(event ? event.name : "Evento") + '</p><div class="credential-code-box"><small>CÓDIGO DE ACESSO</small><strong>' + esc(person.code) + '</strong></div><div class="credential-info"><span><small>INGRESSO</small><strong>' + esc(person.ticketType) + '</strong></span><span><small>STATUS</small><strong>' + esc(statusLabel(status)) + '</strong></span><span><small>DATA</small><strong>' + esc(event ? localDate(event.date, { day: "2-digit", month: "long", year: "numeric" }) : "—") + '</strong></span></div><p class="credential-footnote">Nota: credencial demonstrativa, sem validade de acesso real.</p><div class="modal-actions"><button class="button button-quiet" data-close-credential type="button">Fechar</button><button class="button button-secondary" data-action="copy-code" data-code="' + esc(person.code) + '" type="button">' + icon("copy") + ' Copiar código</button><button class="button button-primary" data-action="print-credential" type="button">' + icon("print") + ' Imprimir credencial</button></div></div>';
    document.getElementById("credential-dialog").showModal();
  }
  async function copyCode(code) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(code);
      else {
        const input = document.createElement("textarea");
        input.value = code;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        input.remove();
      }
      toast("Código copiado", code + " está pronto para compartilhar.", "");
    } catch (_) { toast("Não foi possível copiar", "Selecione o código e copie manualmente.", "warning"); }
  }

  function exportHistory() {
    const entries = filteredHistory();
    const rows = [["Horário", "Participante", "Evento", "Código", "Tipo de ingresso", "Validado por", "Origem"]];
    entries.forEach(function (entry) {
      const person = getParticipant(entry.participantId);
      const event = getEvent(entry.eventId);
      rows.push([new Date(entry.checkedInAt).toLocaleString("pt-BR"), person ? person.name : entry.personName || "", event ? event.name : "", entry.code || "", entry.ticketType || (person && person.ticketType) || "", entry.userName || "", entry.source === "offline" ? "Offline" : "Online"]);
    });
    const csv = "\ufeff" + rows.map(function (row) { return row.map(function (cell) { return '"' + String(cell).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "soleira-historico-check-in.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast("Histórico exportado", entries.length + " registros foram preparados em CSV.");
  }

  function toast(title, message, type) {
    const region = document.getElementById("toast-region");
    const item = document.createElement("div");
    item.className = "toast" + (type ? " " + type : "");
    item.innerHTML = '<span aria-hidden="true">' + icon(type === "error" ? "error" : type === "warning" ? "warning" : "success") + '</span><div><strong>' + esc(title) + '</strong><small>' + esc(message || "") + '</small></div>';
    region.appendChild(item);
    window.setTimeout(function () { item.remove(); }, 4300);
  }

  pageContent.addEventListener("click", function (event) {
    const pageButton = event.target.closest("[data-page]");
    if (pageButton) { setPage(pageButton.dataset.page); return; }
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    const action = actionButton.dataset.action;
    const id = actionButton.dataset.id;
    if (action === "open-checkin") {
      if (actionButton.dataset.event) state.activeEventId = actionButton.dataset.event;
      setPage("checkin");
    } else if (action === "open-event") {
      toast("Detalhes do evento", "Confira os inscritos e a ocupação nos cartões da operação.");
      if (activeUser.role === "organizer") setPage("participants");
    } else if (action === "view-all-events") setPage(activeUser.role === "organizer" ? "participants" : "checkin");
    else if (action === "refresh") refreshFromServer(false).then(function () { render(); });
    else if (action === "new-participant") openParticipantDialog("");
    else if (action === "edit-participant") openParticipantDialog(id);
    else if (action === "credential") openCredential(id);
    else if (action === "lookup-id") {
      const person = getParticipant(id);
      if (person) {
        if (person.ticketStatus === "cancelled") lastLookupResult = { kind: "cancelled", participant: person };
        else if (person.checkedInAt) lastLookupResult = { kind: "used", participant: person };
        else lastLookupResult = { kind: "ready", participant: person };
        showLookup(lastLookupResult);
      }
    } else if (action === "confirm-checkin") {
      const person = getParticipant(id);
      if (person) confirmCheckin(person);
    } else if (action === "sync-queue") syncQueue(false);
    else if (action === "scroll-events") {
      const eventsPanel = document.getElementById("dashboard-events");
      if (eventsPanel) eventsPanel.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    else if (action === "export-history") exportHistory();
    else if (action === "copy-code") copyCode(actionButton.dataset.code);
    else if (action === "print-credential") window.print();
  });
  pageContent.addEventListener("keydown", function (event) {
    const card = event.target.closest('[role="button"][tabindex="0"]');
    if (card && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      card.click();
    }
  });

  document.querySelectorAll("[data-page]").forEach(function (button) {
    button.addEventListener("click", function () { setPage(button.dataset.page); });
  });
  document.querySelectorAll(".role-card").forEach(function (button) {
    button.addEventListener("click", function () {
      selectedRole = button.dataset.role;
      document.querySelectorAll(".role-card").forEach(function (card) { card.classList.toggle("selected", card === button); });
      document.getElementById("demo-user").value = selectedRole === "organizer" ? "Marina Costa" : "Rafael Lima";
    });
  });
  document.getElementById("login-button").addEventListener("click", startDemo);
  ["landing-demo-button", "landing-start-button", "landing-final-button"].forEach(function (id) {
    document.getElementById(id).addEventListener("click", function () { openDemo(); });
  });
  document.getElementById("landing-offline-button").addEventListener("click", function () { openDemo("staff"); });
  document.getElementById("landing-back-button").addEventListener("click", showLanding);
  document.getElementById("demo-user").addEventListener("keydown", function (event) { if (event.key === "Enter") startDemo(); });
  document.getElementById("simulate-offline").addEventListener("click", toggleOffline);
  document.getElementById("change-role").addEventListener("click", function () { activeUser = null; localStorage.removeItem("soleira-demo-user"); showLogin(); });
  document.getElementById("top-user").addEventListener("click", function () { activeUser = null; localStorage.removeItem("soleira-demo-user"); showLogin(); });
  document.getElementById("participant-form").addEventListener("submit", saveParticipant);
  document.querySelectorAll("[data-close-dialog]").forEach(function (button) {
    button.addEventListener("click", function () { document.getElementById("participant-dialog").close(); });
  });
  document.getElementById("credential-dialog").addEventListener("click", function (event) {
    if (event.target === this) this.close();
  });
  document.getElementById("credential-content").addEventListener("click", function (event) {
    const close = event.target.closest("[data-close-credential]");
    if (close) document.getElementById("credential-dialog").close();
  });
  document.getElementById("credential-content").addEventListener("click", function (event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    if (button.dataset.action === "copy-code") copyCode(button.dataset.code);
    if (button.dataset.action === "print-credential") window.print();
  });
  pageContent.addEventListener("input", function (event) {
    if (event.target.id === "participant-search") {
      participantFilters.search = event.target.value;
      updateParticipantCards();
      const input = document.getElementById("participant-search");
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
    if (event.target.id === "history-search") {
      historyFilters.search = event.target.value;
      updateHistory();
      const input = document.getElementById("history-search");
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
  });
  pageContent.addEventListener("change", function (event) {
    const target = event.target;
    if (target.id === "participant-event-filter") participantFilters.event = target.value;
    if (target.id === "participant-type-filter") participantFilters.type = target.value;
    if (target.id === "participant-status-filter") participantFilters.status = target.value;
    if (target.id === "history-event-filter") historyFilters.event = target.value;
    if (target.id === "history-type-filter") historyFilters.type = target.value;
    if (target.id === "history-status-filter") historyFilters.status = target.value;
    if (target.id.indexOf("participant-") === 0) updateParticipantCards();
    if (target.id.indexOf("history-") === 0) updateHistory();
  });

  window.addEventListener("online", function () {
    updateConnection();
    if (!simulateOffline) refreshFromServer(true).then(syncQueue);
  });
  window.addEventListener("offline", updateConnection);
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
    document.getElementById("install-button").hidden = false;
  });
  document.getElementById("install-button").addEventListener("click", async function () {
    if (!deferredInstallPrompt) {
      toast("Instalação disponível pelo navegador", "Abra o menu do navegador e escolha “Adicionar à tela inicial”.");
      return;
    }
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById("install-button").hidden = true;
  });
  function registerServiceWorker() {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    }
  }

  async function init() {
    document.querySelectorAll("[data-icon]").forEach(function (element) {
      element.innerHTML = icon(element.dataset.icon, element.closest(".sidebar") ? "on-dark" : "");
    });
    const saved = await loadSnapshot();
    if (saved) state = Object.assign(stateDefault, saved);
    if (!Array.isArray(state.queue)) state.queue = [];
    if (!Array.isArray(state.history)) state.history = [];
    updateConnection();
    try { activeUser = JSON.parse(localStorage.getItem("soleira-demo-user") || "null"); } catch (_) { activeUser = null; }
    if (activeUser && activeUser.name && activeUser.role) {
      selectedRole = activeUser.role;
      showApp();
      refreshFromServer(true).then(function () { if (!isOffline()) syncQueue(true); });
    } else {
      showLanding();
      registerServiceWorker();
    }
    await persist();
  }
  init();
})();
