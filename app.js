/**
 * AUTO-ÉCOLE K'OWACH ASBL — APPLICATION MOBILE WEB (V2)
 * Auth Secrétaire / Admin, Loader fluide, Reçu PDF avec Mentions Légales
 */

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyyD9Saw0Op_YC81hMaNDQ2cWnkl9M7GVp2l-Pp1zAUJ_DomKGN4baunp_EI09G3tiJ/exec";

const ECOLE = {
  nom: "CENTRE DE FORMATION PROFESSIONNELLE AUTO-ÉCOLE K'OWACH ASBL",
  sigle: "AUTO-ÉCOLE K'OWACH ASBL",
  telephones: "+243 827936480 - +243 842201206",
  ville: "Kinshasa, République Démocratique du Congo"
};

let sessionState = {
  role: null, // "secretaire" | "patron"
  pin: null
};

let currentPhotoBase64 = "";
let dernierDossierPdf = null;
let candidatComplementActif = null;
let patronCache = null;
let patronFilterMode = "jour"; // "jour" | "tous"

document.addEventListener("DOMContentLoaded", () => {
  initAuthScreen();
  initBottomNavigation();
  initPhotoCapture();
  initFinanceLiveCalc();
  initInscriptionSubmit();
  initComplementModule();
  initPatronModule();
  initPdfBannerActions();
});

/* --- Helpers UI (Loader & Toast) --- */
function showLoader(message = "Traitement en cours...") {
  document.getElementById("loaderText").textContent = message;
  document.getElementById("globalLoader").classList.remove("hidden");
}

function hideLoader() {
  document.getElementById("globalLoader").classList.add("hidden");
}

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = "toast " + type;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 250);
  }, 3600);
}

function formatFC(n) {
  return Number(n || 0).toLocaleString("fr-FR") + " FC";
}

async function apiRequest(payload, loaderMsg) {
  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes("COLLE_ICI")) {
    throw new Error("Configurez APPS_SCRIPT_URL dans app.js.");
  }
  showLoader(loaderMsg);
  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Erreur serveur.");
    return data;
  } finally {
    hideLoader();
  }
}

/* =========================================================
   1. AUTHENTIFICATION SECRÉTAIRE & ADMIN (PATRON)
   ========================================================= */
function initAuthScreen() {
  let selectedRole = "secretaire";
  const roleCards = document.querySelectorAll(".role-card");
  const pinLabel = document.getElementById("loginPinLabel");
  const pinInput = document.getElementById("loginPin");

  roleCards.forEach((card) => {
    card.addEventListener("click", () => {
      roleCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      selectedRole = card.dataset.role;
      pinLabel.textContent =
        selectedRole === "patron" ? "Code PIN Administrateur (Patron)" : "Code PIN Secrétaire";
      pinInput.value = "";
      pinInput.focus();
    });
  });

  document.getElementById("formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = pinInput.value.trim();
    if (!pin) return;

    try {
      const res = await apiRequest(
        { action: "authentifier", role: selectedRole, pin },
        "Vérification des accès..."
      );
      sessionState = { role: res.role, pin };
      ouvrirApplicationPourRole(res.role);
      showToast("Bienvenue dans votre espace " + res.label);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("btnLogout").addEventListener("click", () => {
    sessionState = { role: null, pin: null };
    patronCache = null;
    candidatComplementActif = null;
    document.getElementById("loginPin").value = "";
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authScreen").classList.remove("hidden");
  });
}

function ouvrirApplicationPourRole(role) {
  document.getElementById("authScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");

  const badge = document.getElementById("sessionRoleBadge");
  badge.textContent = role === "patron" ? "Espace Administrateur • Patron" : "Espace Secrétariat";

  // Adapter la Bottom Nav selon le rôle
  document.querySelectorAll(".bnav-item").forEach((btn) => {
    const allowed = (btn.dataset.roles || "").split(",");
    if (allowed.includes(role)) {
      btn.classList.remove("hidden");
    } else {
      btn.classList.add("hidden");
    }
  });

  // Vue par défaut : Direction pour le Patron, Inscription pour la Secrétaire
  if (role === "patron") {
    switchAppView("patron");
    chargerDashboardPatron();
  } else {
    switchAppView("inscription");
  }
}

/* =========================================================
   2. NAVIGATION MOBILE (BOTTOM NAV)
   ========================================================= */
function initBottomNavigation() {
  document.querySelectorAll(".bnav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const viewName = btn.dataset.view;
      switchAppView(viewName);
      if (viewName === "patron" && sessionState.role === "patron") {
        chargerDashboardPatron();
      }
    });
  });
}

function switchAppView(viewName) {
  document.querySelectorAll(".bnav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === viewName);
  });
  document.querySelectorAll(".app-view").forEach((v) => v.classList.add("hidden"));
  const target = document.getElementById("view-" + viewName);
  if (target) target.classList.remove("hidden");
}

/* =========================================================
   3. PHOTO CAMÉRA / GALERIE + COMPRESSION
   ========================================================= */
function initPhotoCapture() {
  const cam = document.getElementById("inputCamera");
  const gal = document.getElementById("inputGallery");
  const btnDel = document.getElementById("btnRemovePhoto");

  const onFileSelected = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    compressPhoto(file, 640, 0.72, (dataUrl) => {
      currentPhotoBase64 = dataUrl;
      const img = document.getElementById("photoPreview");
      img.src = dataUrl;
      img.classList.remove("hidden");
      document.getElementById("avatarPlaceholderIcon").classList.add("hidden");
      btnDel.classList.remove("hidden");
    });
  };

  cam.addEventListener("change", onFileSelected);
  gal.addEventListener("change", onFileSelected);

  btnDel.addEventListener("click", () => {
    currentPhotoBase64 = "";
    cam.value = "";
    gal.value = "";
    const img = document.getElementById("photoPreview");
    img.src = "";
    img.classList.add("hidden");
    document.getElementById("avatarPlaceholderIcon").classList.remove("hidden");
    btnDel.classList.add("hidden");
  });
}

function compressPhoto(file, maxW, quality, cb) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      cb(canvas.toDataURL("image/jpeg", quality));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

/* =========================================================
   4. INSCRIPTION & CALCULS FINANCIERS
   ========================================================= */
function initFinanceLiveCalc() {
  const ids = ["fraisInscription", "fraisFormationFournitures", "fraisConnexes", "montantVerse"];
  const refresh = () => {
    const insc = Number(document.getElementById("fraisInscription").value) || 0;
    const formF = Number(document.getElementById("fraisFormationFournitures").value) || 0;
    const conn = Number(document.getElementById("fraisConnexes").value) || 0;
    const paye = Number(document.getElementById("montantVerse").value) || 0;

    const total = insc + formF + conn;
    const reste = Math.max(0, total - paye);

    document.getElementById("calcTotal").textContent = formatFC(total);
    document.getElementById("calcPaye").textContent = formatFC(paye);
    document.getElementById("calcReste").textContent = formatFC(reste);
  };
  ids.forEach((id) => document.getElementById(id).addEventListener("input", refresh));
  refresh();
}

function initInscriptionSubmit() {
  const form = document.getElementById("formInscription");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(
        {
          action: "creerInscription",
          pin: sessionState.pin,
          role: sessionState.role,
          nom: document.getElementById("nom").value.trim(),
          prenom: document.getElementById("prenom").value.trim(),
          lieuNaissance: document.getElementById("lieuNaissance").value.trim(),
          dateNaissance: document.getElementById("dateNaissance").value,
          formation: document.getElementById("formation").value,
          fraisInscription: Number(document.getElementById("fraisInscription").value) || 0,
          fraisFormationFournitures: Number(document.getElementById("fraisFormationFournitures").value) || 0,
          fraisConnexes: Number(document.getElementById("fraisConnexes").value) || 0,
          montantVerse: Number(document.getElementById("montantVerse").value) || 0,
          photoBase64: currentPhotoBase64
        },
        "Enregistrement & envoi des alertes..."
      );

      showToast(res.message, "success");
      form.reset();
      document.getElementById("fraisInscription").value = 15000;
      document.getElementById("fraisFormationFournitures").value = 75000;
      document.getElementById("fraisConnexes").value = 0;
      document.getElementById("montantVerse").value = 15000;
      document.getElementById("btnRemovePhoto").click();
      initFinanceLiveCalc();

      afficherCarteRecu(res.dossier);
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

/* =========================================================
   5. COMPLÉMENT / ACOMPTE / SOLDE (SANS DOUBLON)
   ========================================================= */
function initComplementModule() {
  const input = document.getElementById("searchInput");
  const lancerRecherche = async () => {
    try {
      const res = await apiRequest(
        { action: "rechercherCandidat", pin: sessionState.pin, query: input.value.trim() },
        "Recherche du candidat..."
      );
      renderCandidatesSearch(res.candidats || []);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  document.getElementById("btnSearch").addEventListener("click", lancerRecherche);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      lancerRecherche();
    }
  });

  document.querySelectorAll(".preset-chip[data-val]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("montantComplement").value = btn.dataset.val;
      updateNextReste();
    });
  });

  document.getElementById("btnSolderReste").addEventListener("click", () => {
    if (!candidatComplementActif) return;
    document.getElementById("montantComplement").value = candidatComplementActif.resteAPayer;
    updateNextReste();
  });

  document.getElementById("montantComplement").addEventListener("input", updateNextReste);

  document.getElementById("formComplement").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!candidatComplementActif) return;
    try {
      const montant = Number(document.getElementById("montantComplement").value) || 0;
      const res = await apiRequest(
        {
          action: "ajouterComplement",
          pin: sessionState.pin,
          role: sessionState.role,
          matricule: candidatComplementActif.matricule,
          montantVerse: montant
        },
        "Validation du versement..."
      );
      showToast(res.message, "success");
      afficherCarteRecu(res.dossier);
      document.getElementById("complementDrawer").classList.add("hidden");
      candidatComplementActif = null;
      lancerRecherche();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

function renderCandidatesSearch(list) {
  const container = document.getElementById("candidatesList");
  container.innerHTML = "";
  if (!list.length) {
    container.innerHTML = `<p class="muted">Aucun candidat trouvé pour cette recherche.</p>`;
    return;
  }

  list.forEach((c) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "cand-item-card";
    const solde = c.resteAPayer === 0;
    card.innerHTML = `
      <div class="cand-item-left">
        <strong>${c.nomComplet}</strong>
        <span>${c.matricule} • ${c.formation}</span>
      </div>
      <div class="cand-item-right">
        <span class="pill-due ${solde ? "pill-paid" : ""}">
          ${solde ? "SOLDÉ" : "Reste " + formatFC(c.resteAPayer)}
        </span>
      </div>
    `;
    card.addEventListener("click", () => ouvrirFicheComplement(c));
    container.appendChild(card);
  });
}

function ouvrirFicheComplement(c) {
  candidatComplementActif = c;
  const drawer = document.getElementById("complementDrawer");
  drawer.classList.remove("hidden");

  document.getElementById("compMatricule").textContent = c.matricule;
  document.getElementById("compNom").textContent = c.nomComplet;
  document.getElementById("compFormation").textContent = c.formation;

  const img = document.getElementById("compPhoto");
  if (c.photoBase64) {
    img.src = c.photoBase64;
    img.classList.remove("hidden");
  } else {
    img.classList.add("hidden");
  }

  document.getElementById("compTotal").textContent = formatFC(c.totalAPayer);
  document.getElementById("compPaye").textContent = formatFC(c.totalPaye);
  document.getElementById("compReste").textContent = formatFC(c.resteAPayer);

  const inp = document.getElementById("montantComplement");
  inp.max = c.resteAPayer;
  inp.value = c.resteAPayer >= 50000 ? 50000 : c.resteAPayer;
  updateNextReste();
  drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function updateNextReste() {
  if (!candidatComplementActif) return;
  const v = Number(document.getElementById("montantComplement").value) || 0;
  const next = Math.max(0, candidatComplementActif.resteAPayer - v);
  document.getElementById("compNextReste").textContent = formatFC(next);
}

/* =========================================================
   6. ESPACE ADMINISTRATEUR (PATRON)
   ========================================================= */
function initPatronModule() {
  document.getElementById("btnRefreshPatron").addEventListener("click", () => {
    chargerDashboardPatron(document.getElementById("filterDateInput").value.trim());
  });

  document.getElementById("btnApplyFilter").addEventListener("click", () => {
    chargerDashboardPatron(document.getElementById("filterDateInput").value.trim());
  });

  document.getElementById("segJour").addEventListener("click", () => {
    patronFilterMode = "jour";
    document.getElementById("segJour").classList.add("active");
    document.getElementById("segTous").classList.remove("active");
    if (patronCache) renderPatronList(patronCache);
  });

  document.getElementById("segTous").addEventListener("click", () => {
    patronFilterMode = "tous";
    document.getElementById("segTous").classList.add("active");
    document.getElementById("segJour").classList.remove("active");
    if (patronCache) renderPatronList(patronCache);
  });

  document.getElementById("btnCloseEdit").addEventListener("click", () => {
    document.getElementById("editModal").classList.add("hidden");
  });

  document.getElementById("formEdit").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(
        {
          action: "modifierCandidat",
          pin: sessionState.pin,
          matricule: document.getElementById("editMatricule").value,
          nom: document.getElementById("editNom").value.trim(),
          prenom: document.getElementById("editPrenom").value.trim(),
          lieuNaissance: document.getElementById("editLieu").value.trim(),
          dateNaissance: document.getElementById("editDateNais").value.trim(),
          formation: document.getElementById("editFormation").value.trim(),
          totalPaye: Number(document.getElementById("editTotalPaye").value) || 0
        },
        "Mise à jour du dossier..."
      );
      document.getElementById("editModal").classList.add("hidden");
      showToast(res.message, "success");
      chargerDashboardPatron(document.getElementById("filterDateInput").value.trim());
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

async function chargerDashboardPatron(dateFiltre = "") {
  try {
    const res = await apiRequest(
      { action: "dashboardPatron", pin: sessionState.pin, dateFiltre },
      "Chargement du tableau de bord..."
    );
    patronCache = res;
    document.getElementById("patronDateSubtitle").textContent = "Journée du " + res.dateFiltre;
    document.getElementById("kpiJour").textContent = formatFC(res.stats.totalEncaisseJour);
    document.getElementById("kpiJourMeta").textContent =
      `${res.stats.nbInscritsJour} inscrit(s) • ${res.stats.nbVersementsJour} encaissement(s)`;
    document.getElementById("kpiGlobal").textContent = formatFC(res.stats.totalEncaisseGlobal);
    document.getElementById("kpiReste").textContent = formatFC(res.stats.totalResteAPayerGlobal);
    renderPatronList(res);
  } catch (err) {
    showToast(err.message, "error");
  }
}

function renderPatronList(data) {
  const container = document.getElementById("patronCandidatesContainer");
  container.innerHTML = "";
  const items = patronFilterMode === "jour" ? data.candidatsJour : data.tousCandidats;

  if (!items || !items.length) {
    container.innerHTML = `<div class="surface-card"><p class="muted">Aucun candidat sur cette sélection.</p></div>`;
    return;
  }

  items.forEach((c) => {
    const el = document.createElement("div");
    el.className = "patron-cand-card";
    const solde = c.resteAPayer === 0;
    el.innerHTML = `
      <div class="pcard-top">
        <div>
          <span class="mat-pill">${c.matricule}</span>
          <h4>${c.nomComplet}</h4>
          <span class="muted">${c.formation} • ${c.dateHeureCreation}</span>
        </div>
        <span class="pill-due ${solde ? "pill-paid" : ""}">
          ${solde ? "SOLDÉ" : "Reste " + formatFC(c.resteAPayer)}
        </span>
      </div>
      <div class="pcard-amounts">
        <span>Total : <strong>${formatFC(c.totalAPayer)}</strong></span>
        <span>Payé : <strong class="txt-bleu">${formatFC(c.totalPaye)}</strong></span>
      </div>
      <div class="pcard-actions">
        <button type="button" class="btn-xs edit">Modifier</button>
        <button type="button" class="btn-xs del">Supprimer</button>
      </div>
    `;

    el.querySelector(".edit").addEventListener("click", () => {
      document.getElementById("editMatricule").value = c.matricule;
      document.getElementById("editNom").value = c.nom;
      document.getElementById("editPrenom").value = c.prenom;
      document.getElementById("editLieu").value = c.lieuNaissance || "";
      document.getElementById("editDateNais").value = c.dateNaissance || "";
      document.getElementById("editFormation").value = c.formation || "";
      document.getElementById("editTotalPaye").value = c.totalPaye;
      document.getElementById("editModal").classList.remove("hidden");
    });

    el.querySelector(".del").addEventListener("click", async () => {
      if (!window.confirm(`Supprimer définitivement le dossier de ${c.nomComplet} ?`)) return;
      try {
        const res = await apiRequest(
          { action: "supprimerCandidat", pin: sessionState.pin, matricule: c.matricule },
          "Suppression en cours..."
        );
        showToast(res.message, "success");
        chargerDashboardPatron(document.getElementById("filterDateInput").value.trim());
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    container.appendChild(el);
  });
}

/* =========================================================
   7. REÇU PDF OFFICIEL AVEC MENTIONS LÉGALES
   ========================================================= */
function initPdfBannerActions() {
  document.getElementById("btnDismissRecu").addEventListener("click", () => {
    document.getElementById("recuSheet").classList.add("hidden");
  });
  document.getElementById("btnDownloadPdf").addEventListener("click", () => {
    if (dernierDossierPdf) genererRecuOfficielPdf(dernierDossierPdf);
  });
}

function afficherCarteRecu(dossier) {
  dernierDossierPdf = dossier;
  document.getElementById("recuNomTitre").textContent = `${dossier.nomComplet} (${dossier.matricule})`;
  document.getElementById("recuSubInfo").textContent =
    `Versé : ${formatFC(dossier.montantDernierVersement)} • Reste : ${formatFC(dossier.resteAPayer)}`;
  document.getElementById("recuSheet").classList.remove("hidden");
  document.getElementById("recuSheet").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function genererRecuOfficielPdf(d) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a5" }); // 148 x 210 mm

  // En-tête institutionnel sobre et équilibré
  doc.setFillColor(15, 42, 156); // Bleu K'OWACH
  doc.rect(0, 0, 148, 25, "F");
  doc.setFillColor(220, 38, 38); // Liseré rouge fin
  doc.rect(0, 25, 148, 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("CENTRE DE FORMATION PROFESSIONNELLE", 74, 8, { align: "center" });
  doc.setFontSize(12);
  doc.text("AUTO-ÉCOLE K'OWACH ASBL", 74, 14.5, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.text(`${ECOLE.telephones}  |  ${ECOLE.ville}`, 74, 21, { align: "center" });

  // Titre document & numéro de référence
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("REÇU OFFICIEL D'INSCRIPTION & DE PAIEMENT", 74, 34, { align: "center" });

  // Encadré informations candidat
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(10, 38, 128, 36, 2, 2, "FD");

  if (d.photoBase64 && d.photoBase64.startsWith("data:image/")) {
    try {
      doc.addImage(d.photoBase64, "JPEG", 110, 41, 24, 28);
    } catch (_) {}
  }

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 42, 156);
  doc.text(`Matricule : ${d.matricule}`, 14, 44);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "normal");
  doc.text(`Candidat : ${d.nomComplet}`, 14, 50);
  doc.text(`Né(e) à : ${d.lieuNaissance || "-"} le ${d.dateNaissance || "-"}`, 14, 55.5);
  doc.text(`Formation : ${d.formation}`, 14, 61);
  doc.text(`Date & Heure certifiées : ${d.dateHeure}`, 14, 66.5);
  doc.text(`Opération : ${d.typeOperation || "ENREGISTREMENT"}`, 14, 71.5);

  // Tableau financier structuré
  let y = 82;
  doc.setFillColor(15, 42, 156);
  doc.rect(10, y, 128, 7, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("DÉSIGNATION DES FRAIS", 14, y + 4.8);
  doc.text("MONTANT (FC)", 134, y + 4.8, { align: "right" });

  y += 7;
  const lignes = [
    ["Frais d'inscription administrative", formatFC(d.fraisInscription)],
    ["Frais de formation & fournitures (Syllabus / Permis prov.)", formatFC(d.fraisFormationFournitures)],
    ["Frais connexes", formatFC(d.fraisConnexes)],
    ["COÛT TOTAL DE LA FORMATION", formatFC(d.totalAPayer)],
    ["Montant versé sur cette opération", formatFC(d.montantDernierVersement)],
    ["Total cumulé déjà réglé", formatFC(d.totalPaye)]
  ];

  doc.setFontSize(8.3);
  lignes.forEach((row, idx) => {
    const isBold = idx >= 3;
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    doc.setTextColor(15, 23, 42);
    doc.setDrawColor(226, 232, 240);
    doc.rect(10, y, 128, 6.5);
    doc.text(row[0], 14, y + 4.5);
    doc.text(row[1], 134, y + 4.5, { align: "right" });
    y += 6.5;
  });

  // Ligne Solde / Reste à payer mise en valeur
  doc.setFillColor(d.resteAPayer === 0 ? 236 : 254, d.resteAPayer === 0 ? 253 : 242, d.resteAPayer === 0 ? 245 : 242);
  doc.rect(10, y, 128, 7.5, "F");
  doc.rect(10, y, 128, 7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(d.resteAPayer === 0 ? 5 : 220, d.resteAPayer === 0 ? 150 : 38, d.resteAPayer === 0 ? 105 : 38);
  doc.text(`RESTE À PAYER (${d.statutPaiement})`, 14, y + 5.2);
  doc.text(formatFC(d.resteAPayer), 134, y + 5.2, { align: "right" });

  // Zone Signature & Cachet
  y += 14;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Signature du Candidat", 14, y);
  doc.text("Cachet & Visa Secrétariat K'OWACH ASBL", 134, y, { align: "right" });

  // Mentions légales en pied de page
  doc.setDrawColor(203, 213, 225);
  doc.line(10, 174, 138, 174);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text("MENTIONS LÉGALES & CONDITIONS GÉNÉRALES :", 10, 178.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  const mentions = [
    "1. Ce reçu électronique horodaté fait foi de preuve officielle de paiement auprès de l'Auto-École K'OWACH ASBL.",
    "2. Les frais d'inscription (15 000 FC) sont définitivement acquis à l'établissement et non remboursables après validation.",
    "3. Le solde des frais de formation et fournitures doit être acquitté selon l'échéancier fixé par la Direction avant l'examen.",
    "4. Conformément à la protection des données personnelles, les informations et la photo du candidat sont strictement",
    "   réservées à la gestion pédagogique et administrative interne du Centre de Formation Professionnelle K'OWACH ASBL."
  ];
  let my = 182.5;
  mentions.forEach((m) => {
    doc.text(m, 10, my);
    my += 3.3;
  });

  doc.save(`Recu_KOWACH_${d.matricule}_${d.nom}.pdf`);
}
