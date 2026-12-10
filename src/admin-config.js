const DEPARTMENTS = ["Artibonite", "Centre", "Grand Anse", "Nippes", "Nord", "Nord Est", "Nord Ouest", "Ouest", "Sud", "Sud Est"];
const DEPARTMENT_CODES = { artibonite: "AR", centre: "CE", "grand anse": "GA", nippes: "NI", nord: "NO", "nord est": "NE", "nord ouest": "NW", ouest: "OU", sud: "SU", "sud est": "SE" };
const ZONES = { local: "Locale", regional: "Régionale", national: "Nationale" };
const RATE_BASE = { status: "draft", currency: "HTG", tierBasis: "rounded_billable_kg", volumetricDivisor: 6000, minimumBillableKg: 1, maxAutoQuoteKg: 100 };

function esc(value = "") { return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function normalize(value = "") { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function departmentCode(name) { return DEPARTMENT_CODES[normalize(name)] || ""; }
function businessDateToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Port-au-Prince", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function communeCode(department, commune) {
  const code = departmentCode(department);
  const slug = commune.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return code && slug ? `${code}-${slug}` : "";
}
function errorText(error, fallback) {
  const messages = {
    ADMIN_REQUIRED: "Cette page est réservée à un compte administrateur HAIPAC.",
    AUTH_REQUIRED: "Ta session a expiré. Reconnecte-toi au tableau de bord.",
    AUTH_INVALID: "La session n’a pas pu être vérifiée. Reconnecte-toi.",
    COMMUNE_NOT_COVERED: "Choisis une commune active comme point d’origine.",
    CREATE_NEW_VERSION_TO_CHANGE_ACTIVE_RATE: "Un barème actif ne se modifie pas directement. Crée une nouvelle version.",
    RATE_CARD_INVALID: "Le service a refusé le barème : vérifie les dates d’effet et les champs de chaque palier.",
    RATE_VERSION_INVALID: "L’identifiant de version du barème n’est pas valide.",
    INTERNAL_ERROR: "Le service n’a pas pu enregistrer le brouillon. Réessaie; si l’erreur revient, contacte le support.",
  };
  if (messages[error?.message]) return messages[error.message];
  if (error instanceof Error && !/^[A-Z0-9_]+$/.test(error.message)) return error.message;
  return fallback;
}
function showMessage(root, message, type = "error") {
  const node = root.querySelector("[data-admin-message]");
  if (!node) return;
  node.textContent = message;
  node.className = `admin-config-message is-${type}`;
  node.hidden = false;
  node.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function renderReadiness(overview) {
  const labels = {
    firebaseAdminIdentity: "Identité Firebase Admin / OIDC", smartCutSignature: "Signature Smart Cut → HAIPAC",
    secureClaimEmail: "Chiffrement des liens de réclamation", deliveryCodeSecret: "Secret des codes de remise",
    trackingRateLimit: "Protection du suivi public", emailProvider: "E-mail transactionnel",
    cronSecret: "Traitement sécurisé de la file e-mail", legalContentApproved: "Contenus juridiques validés",
    operationsReady: "Procédures opérationnelles validées", publicUrlConfigured: "URL publique HTTPS configurée",
  };
  const environment = overview.environment || {};
  return `<section class="panel admin-config-readiness"><div class="admin-config-heading"><div><span class="eyebrow">ÉTAT DE MISE EN SERVICE</span><h2>${overview.productionReady ? "Prêt pour la production" : "Configuration incomplète"}</h2></div><span class="admin-config-pill ${overview.productionReady ? "is-ready" : ""}">${overview.productionReady ? "PRÊT" : "À COMPLÉTER"}</span></div><div class="admin-config-stats"><div><b>${esc(overview.activeRateVersion || "Aucun")}</b><small>Barème actif</small></div><div><b>${Number(overview.activeCommuneCount || 0)}</b><small>Communes actives</small></div><div><b>${Number(overview.openShipmentCount || 0)}</b><small>Colis en cours</small></div><div><b>${Number(overview.pendingEmailCount || 0)}</b><small>E-mails en attente</small></div></div><details class="admin-config-checks"><summary>Vérifications de production</summary><ul>${Object.entries(environment).map(([key, ready]) => `<li><span class="${ready ? "check-ok" : "check-missing"}">${ready ? "✓" : "!"}</span>${esc(labels[key] || key)}<b>${ready ? "Configuré" : "À configurer"}</b></li>`).join("")}</ul></details></section>`;
}

function renderTier(zone, tier = {}) {
  const method = tier.method || "first_kg_plus_additional";
  const firstMethod = method === "first_kg_plus_additional";
  return `<div class="admin-rate-tier" data-rate-tier data-zone="${zone}"><div class="admin-rate-tier-top"><b data-tier-title>Tranche</b><button type="button" class="admin-text-action" data-remove-tier aria-label="Supprimer la tranche">Supprimer</button></div><div class="admin-rate-tier-fields"><label>À partir de (kg)<input type="number" min="1" step="1" data-tier-min value="${tier.minBillableKg ?? ""}" required></label><label>Jusqu’à (kg)<input type="number" min="1" step="1" data-tier-max value="${tier.maxBillableKg ?? ""}" placeholder="Sans limite"></label><label>Calcul<select data-tier-method><option value="first_kg_plus_additional" ${firstMethod ? "selected" : ""}>1er kg + kg suivants</option><option value="per_kg" ${!firstMethod ? "selected" : ""}>Prix par kg</option></select></label><label data-tier-first-wrap ${firstMethod ? "" : "hidden"}>Prix du 1er kg (HTG)<input type="number" min="0" step="1" data-tier-first value="${firstMethod ? tier.firstKgHtg ?? "" : ""}" ${firstMethod ? "required" : ""}></label><label data-tier-additional-wrap ${firstMethod ? "" : "hidden"}>Chaque kg suivant (HTG)<input type="number" min="0" step="1" data-tier-additional value="${firstMethod ? tier.additionalKgHtg ?? "" : ""}" ${firstMethod ? "required" : ""}></label><label data-tier-perkg-wrap ${firstMethod ? "hidden" : ""}>Prix par kg (HTG)<input type="number" min="0" step="1" data-tier-perkg value="${!firstMethod ? tier.pricePerKgHtg ?? "" : ""}" ${!firstMethod ? "required" : ""}></label></div></div>`;
}

function renderRateForm(rateCards, activeVersion) {
  const drafts = (rateCards || []).filter((card) => card.status === "draft");
  const active = (rateCards || []).find((card) => card.id === activeVersion);
  return `<section class="panel admin-config-section"><div class="admin-config-heading"><div><span class="eyebrow">TARIFICATION</span><h2>Barème HTG</h2></div></div><p class="admin-config-help">Les tarifs ci-dessous s’appliquent par colis. Le poids facturable est le maximum entre poids réel et poids volumétrique (L × l × h ÷ 6000), au minimum 1 kg, arrondi au kilo supérieur.</p>${active ? `<div class="admin-current-rate"><b>Version active : ${esc(activeVersion)}</b><span>Elle reste inchangée tant qu’une nouvelle version n’est pas activée.</span></div>` : `<div class="admin-current-rate is-warning"><b>Aucun barème actif</b><span>Les devis restent indisponibles jusqu’à l’activation d’un tarif approuvé.</span></div>`}${drafts.length ? `<label class="admin-load-draft">Reprendre un brouillon existant<select data-load-draft><option value="">Choisir une version</option>${drafts.map((card) => `<option value="${esc(card.id)}">${esc(card.id)}</option>`).join("")}</select></label>` : ""}<form data-rate-form><div class="admin-rate-meta"><label>Nouvelle version<input name="version" maxlength="50" pattern="[A-Za-z0-9._\\-]{1,50}" placeholder="ex. tarif-decembre-v1" required></label><label>Poids maximum automatique (kg)<input name="maxAutoQuoteKg" type="number" min="1" max="1000" step="1" value="100" required></label><label>Date de début d’effet<input name="effectiveFrom" type="date" value="${businessDateToday()}" required></label><label>Date de fin d’effet (facultative)<input name="effectiveUntil" type="date"></label></div><div class="admin-zone-grid">${Object.entries(ZONES).map(([zone, name]) => `<fieldset class="admin-zone"><legend>${name}</legend><div class="admin-tier-list" data-tier-list="${zone}">${renderTier(zone, { minBillableKg: 1, maxBillableKg: null })}</div><button type="button" class="admin-button secondary" data-add-tier="${zone}">＋ Ajouter un palier</button></fieldset>`).join("")}</div><p class="admin-config-help">Chaque zone doit avoir au moins un palier. Les paliers doivent commencer à 1 kg, se suivre sans trou et couvrir le poids maximum choisi. Utilise uniquement les montants approuvés par HAIPAC.</p><div class="admin-config-actions"><button class="admin-button secondary" type="submit">Enregistrer comme brouillon</button><button class="admin-button primary" type="button" data-activate-rate disabled>Activer le brouillon enregistré</button></div></form></section>`;
}

function renderAdmin(data) {
  const { overview, communes, origin, rateData } = data;
  return `<div class="admin-config-page">${renderReadiness(overview)}<div class="admin-config-message" data-admin-message role="status" hidden></div><section class="panel admin-config-section"><div class="admin-config-heading"><div><span class="eyebrow">ZONE D’EXPÉDITION</span><h2>Point d’origine</h2></div></div><p class="admin-config-help">L’origine détermine la zone tarifaire. Sélectionne le vrai point de départ utilisé par HAIPAC.</p><form data-origin-form class="admin-origin-form"><label>Commune d’origine<select name="communeCode" required><option value="">Sélectionner une commune active</option>${communes.filter((item) => item.active).map((item) => `<option value="${esc(item.code)}" ${item.code === origin ? "selected" : ""}>${esc(item.name)} · ${esc(item.departmentName)}</option>`).join("")}</select></label><button class="admin-button primary" type="submit" ${communes.some((item) => item.active) ? "" : "disabled"}>Enregistrer l’origine</button></form></section><section class="panel admin-config-section"><div class="admin-config-heading"><div><span class="eyebrow">COUVERTURE</span><h2>Communes desservies</h2></div><span class="admin-config-pill">${communes.filter((item) => item.active).length} active(s)</span></div><p class="admin-config-help">Ajoute uniquement les communes réellement desservies. Les devis ne sont proposés que pour les communes actives.</p><div class="admin-commune-list">${communes.map((item) => `<article class="admin-commune-row"><div><b>${esc(item.name)} <small>${esc(item.code)}</small></b><span>${esc(item.departmentName)} · ${esc(item.departmentCode)}</span></div><span class="admin-config-pill ${item.active ? "is-ready" : ""}">${item.active ? "Active" : "Inactive"}</span><button type="button" class="admin-text-action" data-edit-commune="${esc(item.code)}">Modifier</button></article>`).join("") || `<p class="admin-empty">Aucune commune configurée.</p>`}</div><details class="admin-commune-details"><summary>Ajouter ou modifier une commune</summary><form data-commune-form><label>Nom de la commune<input name="name" maxlength="100" required></label><label>Département<select name="departmentName" required><option value="">Choisir un département</option>${DEPARTMENTS.map((name) => `<option>${name}</option>`).join("")}</select></label><label>Code généré<input data-commune-code readonly placeholder="Choisir le département et saisir le nom"></label><label class="admin-checkbox"><input name="active" type="checkbox" checked>Active pour les devis</label><p class="admin-config-help" data-commune-edit-help hidden></p><div class="admin-config-actions"><button class="admin-button primary" type="submit">Enregistrer la commune</button><button class="admin-button secondary" type="button" data-reset-commune>Nouvelle commune</button></div></form></details></section>${renderRateForm(rateData.rateCards || [], rateData.activeVersion || overview.activeRateVersion)}</div>`;
}

async function fetchAdminData(user, api) {
  const [overview, communeData, rateData, originData] = await Promise.all([
    api("v1/admin/overview"), api("v1/admin/communes"), api("v1/admin/rate-cards"), api("v1/admin/dispatch-origin"),
  ]);
  return { overview, communes: communeData.communes || [], rateData, origin: originData.originCommuneCode || "" };
}

function readRateForm(form) {
  const version = form.elements.version.value.trim();
  const effectiveFrom = form.elements.effectiveFrom.value;
  const effectiveUntil = form.elements.effectiveUntil.value || null;
  const maxAutoQuoteKg = Number(form.elements.maxAutoQuoteKg.value);
  if (!/^[A-Za-z0-9._-]{1,50}$/.test(version)) throw new Error("Saisis un identifiant de version valide.");
  const isIsoDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (!isIsoDate(effectiveFrom) || (effectiveUntil && !isIsoDate(effectiveUntil))) throw new Error("Saisis une date de début valide et, si nécessaire, une date de fin valide.");
  if (effectiveUntil && effectiveUntil < effectiveFrom) throw new Error("La date de fin doit être le même jour ou après la date de début.");
  if (!Number.isInteger(maxAutoQuoteKg) || maxAutoQuoteKg < 1 || maxAutoQuoteKg > 1000) throw new Error("Le poids maximum doit être un entier entre 1 et 1000 kg.");
  const zones = {};
  for (const zone of Object.keys(ZONES)) {
    const rows = [...form.querySelectorAll(`[data-tier-list="${zone}"] [data-rate-tier]`)];
    const tiers = rows.map((row) => {
      const minBillableKg = Number(row.querySelector("[data-tier-min]").value);
      const maxRaw = row.querySelector("[data-tier-max]").value.trim();
      const maxBillableKg = maxRaw === "" ? null : Number(maxRaw);
      const method = row.querySelector("[data-tier-method]").value;
      if (!Number.isInteger(minBillableKg) || minBillableKg < 1 || (maxBillableKg !== null && (!Number.isInteger(maxBillableKg) || maxBillableKg < minBillableKg))) throw new Error(`Vérifie les limites de poids des paliers de la zone ${ZONES[zone]}.`);
      if (method === "first_kg_plus_additional") {
        const firstKgHtg = row.querySelector("[data-tier-first]").value;
        const additionalKgHtg = row.querySelector("[data-tier-additional]").value;
        if (firstKgHtg === "" || additionalKgHtg === "" || !Number.isInteger(Number(firstKgHtg)) || Number(firstKgHtg) < 0 || !Number.isInteger(Number(additionalKgHtg)) || Number(additionalKgHtg) < 0) throw new Error(`Saisis les deux montants HTG approuvés pour la zone ${ZONES[zone]}.`);
        return { minBillableKg, maxBillableKg, method, firstKgHtg: Number(firstKgHtg), additionalKgHtg: Number(additionalKgHtg) };
      }
      const pricePerKgHtg = row.querySelector("[data-tier-perkg]").value;
      if (pricePerKgHtg === "" || !Number.isInteger(Number(pricePerKgHtg)) || Number(pricePerKgHtg) < 0) throw new Error(`Saisis le tarif HTG approuvé par kg pour la zone ${ZONES[zone]}.`);
      return { minBillableKg, maxBillableKg, method, pricePerKgHtg: Number(pricePerKgHtg) };
    }).sort((a, b) => a.minBillableKg - b.minBillableKg);
    if (!tiers.length || tiers.length > 12) throw new Error(`La zone ${ZONES[zone]} doit contenir entre 1 et 12 paliers.`);
    if (tiers[0].minBillableKg !== 1) throw new Error(`Le premier palier de la zone ${ZONES[zone]} doit commencer à 1 kg.`);
    for (let i = 0; i < tiers.length; i += 1) {
      const current = tiers[i]; const next = tiers[i + 1];
      if (current.maxBillableKg === null && next) throw new Error(`Le palier sans limite doit être le dernier dans ${ZONES[zone]}.`);
      if (next && current.maxBillableKg !== next.minBillableKg - 1) throw new Error(`Les paliers de la zone ${ZONES[zone]} doivent se suivre sans trou ni chevauchement.`);
    }
    const last = tiers.at(-1);
    if (last.maxBillableKg !== null && last.maxBillableKg < maxAutoQuoteKg) throw new Error(`La zone ${ZONES[zone]} doit couvrir jusqu’à ${maxAutoQuoteKg} kg.`);
    zones[zone] = tiers;
  }
  return { ...RATE_BASE, version, effectiveFrom, effectiveUntil, maxAutoQuoteKg, zones };
}

function fillRateForm(form, card) {
  form.elements.version.value = card.version || card.id || "";
  form.elements.effectiveFrom.value = card.effectiveFrom || businessDateToday();
  form.elements.effectiveUntil.value = card.effectiveUntil || "";
  form.elements.maxAutoQuoteKg.value = card.maxAutoQuoteKg || 100;
  for (const zone of Object.keys(ZONES)) {
    const list = form.querySelector(`[data-tier-list="${zone}"]`);
    list.innerHTML = (card.zones?.[zone] || []).map((tier) => renderTier(zone, tier)).join("") || renderTier(zone, { minBillableKg: 1, maxBillableKg: null });
    refreshTierTitles(list);
  }
  form.querySelector("[data-activate-rate]").disabled = true;
  delete form.dataset.savedVersion;
}

function refreshTierTitles(list) {
  [...list.querySelectorAll("[data-rate-tier]")].forEach((row, index, rows) => {
    row.querySelector("[data-tier-title]").textContent = `Palier ${index + 1}`;
    row.querySelector("[data-remove-tier]").disabled = rows.length <= 1;
  });
}

export async function mountAdminConfiguration(root, user, api) {
  if (!root || !user) return;
  root.innerHTML = `<div class="admin-config-page"><p class="panel admin-config-loading">Chargement de la configuration…</p></div>`;
  if (user && root.dataset.adminRole !== "admin") {
    root.innerHTML = `<section class="panel admin-config-denied"><h2>Accès administrateur requis</h2><p>Cette page est réservée au compte administrateur HAIPAC.</p></section>`;
    return;
  }
  let data;
  try {
    data = await fetchAdminData(user, api);
  } catch (error) {
    if (root.isConnected) root.innerHTML = `<section class="panel admin-config-denied"><h2>Configuration indisponible</h2><p>${esc(errorText(error, "Impossible de charger la configuration HAIPAC. Vérifie la connexion au service puis réessaie."))}</p><button type="button" class="admin-button secondary" data-reload-admin>Réessayer</button></section>`;
    root.querySelector("[data-reload-admin]")?.addEventListener("click", () => mountAdminConfiguration(root, user, api));
    return;
  }
  if (!root.isConnected) return;
  root.innerHTML = renderAdmin(data);
  const reload = async (message) => {
    const refreshed = await fetchAdminData(user, api);
    if (root.isConnected) root.innerHTML = renderAdmin(refreshed);
    if (root.isConnected) { bind(refreshed); showMessage(root, message, "success"); }
  };
  const bind = (currentData) => {
    const communeForm = root.querySelector("[data-commune-form]");
    const communeName = communeForm?.elements.name;
    const department = communeForm?.elements.departmentName;
    let editingCode = "";
    const updateCode = () => { root.querySelector("[data-commune-code]").value = communeCode(department.value, communeName.value); };
    communeName?.addEventListener("input", updateCode);
    department?.addEventListener("change", updateCode);
    root.querySelectorAll("[data-edit-commune]").forEach((button) => button.addEventListener("click", () => {
      const item = currentData.communes.find((entry) => entry.code === button.dataset.editCommune);
      if (!item) return;
      communeForm.elements.name.value = item.name;
      communeForm.elements.departmentName.value = item.departmentName;
      communeForm.elements.active.checked = item.active === true;
      editingCode = item.code;
      communeName.readOnly = true;
      department.disabled = true;
      const editHelp = root.querySelector("[data-commune-edit-help]");
      editHelp.hidden = false;
      editHelp.textContent = item.code === currentData.origin && item.active === true
        ? "Le point d’origine actuel doit rester actif. Choisis une autre origine avant de désactiver cette commune."
        : "En modification, le nom et le département sont verrouillés pour éviter un doublon. Change seulement l’état actif.";
      communeForm.elements.active.disabled = item.code === currentData.origin && item.active === true;
      updateCode();
      root.querySelector(".admin-commune-details").open = true;
      communeForm.scrollIntoView({ behavior: "smooth", block: "center" });
    }));
    root.querySelector("[data-reset-commune]")?.addEventListener("click", () => {
      communeForm.reset(); editingCode = ""; communeName.readOnly = false; department.disabled = false;
      communeForm.elements.active.disabled = false; root.querySelector("[data-commune-edit-help]").hidden = true;
      updateCode();
    });
    communeForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submit = communeForm.querySelector("button[type=submit]"); submit.disabled = true;
      try {
        const name = communeForm.elements.name.value.trim(); const departmentName = department.value;
        const code = communeCode(departmentName, name); const codeForDepartment = departmentCode(departmentName);
        if (!code || !codeForDepartment) throw new Error("Nom de commune ou département invalide.");
        if (editingCode && code !== editingCode) throw new Error("Le code d’une commune existante ne peut pas être modifié.");
        await api(`v1/admin/communes/${encodeURIComponent(code)}`, { method: "PUT", body: JSON.stringify({ name, departmentName, departmentCode: codeForDepartment, active: communeForm.elements.active.checked }) });
        await reload("Commune enregistrée.");
      } catch (error) { showMessage(root, errorText(error, "Impossible d’enregistrer la commune. Vérifie son nom et son département.")); }
      finally { if (submit.isConnected) submit.disabled = false; }
    });
    root.querySelector("[data-origin-form]")?.addEventListener("submit", async (event) => {
      event.preventDefault(); const form = event.currentTarget; const submit = form.querySelector("button[type=submit]"); submit.disabled = true;
      try { await api("v1/admin/dispatch-origin", { method: "PUT", body: JSON.stringify({ communeCode: form.elements.communeCode.value }) }); await reload("Point d’origine enregistré."); }
      catch (error) { showMessage(root, errorText(error, "L’origine doit correspondre à une commune active.")); }
      finally { if (submit.isConnected) submit.disabled = false; }
    });
    const rateForm = root.querySelector("[data-rate-form]");
    rateForm?.querySelectorAll("[data-tier-list]").forEach(refreshTierTitles);
    root.querySelectorAll("[data-add-tier]").forEach((button) => button.addEventListener("click", () => {
      const list = rateForm.querySelector(`[data-tier-list="${button.dataset.addTier}"]`);
      if (list.querySelectorAll("[data-rate-tier]").length >= 12) return showMessage(root, "Une zone ne peut pas avoir plus de 12 paliers.");
      const lastMax = list.querySelector("[data-rate-tier]:last-child [data-tier-max]")?.value.trim();
      if (list.querySelector("[data-rate-tier]") && lastMax === "") return showMessage(root, "Indique la limite du palier actuel avant d’en ajouter un autre.");
      const minBillableKg = lastMax ? Number(lastMax) + 1 : 1;
      list.insertAdjacentHTML("beforeend", renderTier(button.dataset.addTier, { minBillableKg, maxBillableKg: null })); refreshTierTitles(list);
    }));
    rateForm?.addEventListener("change", (event) => {
      if (event.target.matches("[data-tier-method]")) {
        const row = event.target.closest("[data-rate-tier]"); const first = event.target.value === "first_kg_plus_additional";
        row.querySelector("[data-tier-first-wrap]").hidden = !first;
        row.querySelector("[data-tier-additional-wrap]").hidden = !first;
        row.querySelector("[data-tier-perkg-wrap]").hidden = first;
        row.querySelector("[data-tier-first]").required = first;
        row.querySelector("[data-tier-additional]").required = first;
        row.querySelector("[data-tier-perkg]").required = !first;
      }
      if (event.target.matches("[data-tier-min], [data-tier-max], [data-tier-method], [data-tier-first], [data-tier-additional], [data-tier-perkg], [name=version], [name=effectiveFrom], [name=effectiveUntil], [name=maxAutoQuoteKg]")) {
        rateForm.querySelector("[data-activate-rate]").disabled = true;
        delete rateForm.dataset.savedVersion;
      }
    });
    rateForm?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove-tier]"); if (!button) return;
      const list = button.closest("[data-tier-list]"); button.closest("[data-rate-tier]").remove(); refreshTierTitles(list);
    });
    rateForm?.addEventListener("submit", async (event) => {
      event.preventDefault(); const submit = rateForm.querySelector("button[type=submit]"); submit.disabled = true;
      try {
        const card = readRateForm(rateForm);
        await api(`v1/admin/rate-cards/${encodeURIComponent(card.version)}`, { method: "PUT", body: JSON.stringify(card) });
        rateForm.dataset.savedVersion = card.version;
        const activate = rateForm.querySelector("[data-activate-rate]"); activate.disabled = false; activate.dataset.version = card.version;
        showMessage(root, "Brouillon enregistré. Il ne change pas les devis tant qu’il n’est pas activé.", "success");
      } catch (error) { showMessage(root, errorText(error, "Vérifie les montants, les paliers et l’identifiant de version.")); }
      finally { if (submit.isConnected) submit.disabled = false; }
    });
    root.querySelector("[data-activate-rate]")?.addEventListener("click", async (event) => {
      const button = event.currentTarget; const version = button.dataset.version;
      if (!version || rateForm.dataset.savedVersion !== version) return showMessage(root, "Enregistre d’abord ce brouillon, puis active-le.");
      if (!window.confirm(`Activer le barème ${version} avec les tarifs saisis ? Cette action modifiera les prochains devis de production.`)) return;
      button.disabled = true;
      try { await api(`v1/admin/rate-cards/${encodeURIComponent(version)}/activate`, { method: "POST" }); await reload(`Barème ${version} activé.`); }
      catch (error) { showMessage(root, errorText(error, "Activation refusée. Vérifie que les trois zones ont des paliers complets sans interruption.")); button.disabled = false; }
    });
    root.querySelector("[data-load-draft]")?.addEventListener("change", (event) => {
      const draft = currentData.rateData.rateCards?.find((card) => card.id === event.target.value && card.status === "draft");
      if (draft) fillRateForm(rateForm, draft);
    });
  };
  bind(data);
}
