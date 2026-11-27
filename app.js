/**
 * AUTO-ÉCOLE K'OWACH ASBL - FRONTEND VS CODE / VERCEL
 * Gère : Inscription, Capture Photo (caméra/fichier), Complément de paiement,
 *        Tableau de bord Patron (PIN), CRUD Patron & Reçu PDF.
 */

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzISrw60YyycC43HCMlcXa-3Xlw6UjfCGRq8UwXcJ1_MSv6aO7FGqSdde0zTC72osMv/exec";

const ECOLE_INFO = {
  nom: "CENTRE DE FORMATION PROFESSIONNELLE AUTO-ÉCOLE K'OWACH ASBL",
  telephones: "+243 827936480 - +243 842201206"
};

let currentPhotoBase64 = "";
let dernierDossierPourPdf = null;
let candidatSelectionneComplement = null;
let patronPinActif = "";
let patronDataCache = null;
let vuePatronMode = "jour"; // "jour" ou "tous"

/* --- Initialisation --- */
document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initPhotoHandlers();
  initFinanceCalculator();
  initInscriptionForm();
  initComplementHandlers();
  initPatronHandlers();
  initPdfBanner();
});

function formatFC(val) {
  return Number(val || 0).toLocaleString("fr-FR") + " FC";
}

function showAlert(message, type = "success") {
  const box = document.getElementById("alertBox");
  box.textContent = message;
  box.className = "alert " + (type === "error" ? "alert-error" : "alert-success");
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function hideAlert() {
  document.getElementById("alertBox").className = "alert hidden";
}

async function callBackend(payload) {
  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes("COLLE_ICI")) {
    throw new Error("Configurez d'abord APPS_SCRIPT_URL dans le fichier app.js.");
  }
  const resp = await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  const data = await resp.json();
  if (!data.ok) {
    throw new Error(data.error || "Erreur côté serveur.");
  }
  return data;
}

/* --- Navigation par onglets --- */
function initNavigation() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      document.getElementById("tab-" + target).classList.add("active");
      hideAlert();
    });
  });
}

/* --- Photo : Caméra ou Fichier + Compression légère --- */
function initPhotoHandlers() {
  const camInput = document.getElementById("inputCamera");
  const fileInput = document.getElementById("inputFichierPhoto");
  const btnRemove = document.getElementById("btnSupprimerPhoto");

  const handleFile = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    compressImageFile(file, 640, 0.72, (dataUrl) => {
      currentPhotoBase64 = dataUrl;
      const preview = document.getElementById("photoPreview");
      preview.src = dataUrl;
      preview.classList.remove("hidden");
      document.getElementById("photoPlaceholder").classList.add("hidden");
      btnRemove.classList.remove("hidden");
    });
  };

  camInput.addEventListener("change", handleFile);
  fileInput.addEventListener("change", handleFile);

  btnRemove.addEventListener("click", () => {
    currentPhotoBase64 = "";
    camInput.value = "";
    fileInput.value = "";
    document.getElementById("photoPreview").src = "";
    document.getElementById("photoPreview").classList.add("hidden");
    document.getElementById("photoPlaceholder").classList.remove("hidden");
    btnRemove.classList.add("hidden");
  });
}

function compressImageFile(file, maxWidth, quality, callback) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (w > maxWidth) {
        h = Math.round((h * maxWidth) / w);
        w = maxWidth;
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      callback(canvas.toDataURL("image/jpeg", quality));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

/* --- Calcul financier temps réel (Inscription) --- */
function initFinanceCalculator() {
  const ids = ["fraisInscription", "fraisFormationFournitures", "fraisConnexes", "montantVerse"];
  const updateCalc = () => {
    const insc = Number(document.getElementById("fraisInscription").value) || 0;
    const formFourn = Number(document.getElementById("fraisFormationFournitures").value) || 0;
    const conn = Number(document.getElementById("fraisConnexes").value) || 0;
    const verse = Number(document.getElementById("montantVerse").value) || 0;

    const total = insc + formFourn + conn;
    const reste = Math.max(0, total - verse);

    document.getElementById("calcTotal").textContent = formatFC(total);
    document.getElementById("calcPaye").textContent = formatFC(verse);
    document.getElementById("calcReste").textContent = formatFC(reste);
  };

  ids.forEach((id) => {
    document.getElementById(id).addEventListener("input", updateCalc);
  });
  updateCalc();
}

/* --- Soumission Nouvelle Inscription --- */
function initInscriptionForm() {
  const form = document.getElementById("formInscription");
  const btn = document.getElementById("btnSubmitInscription");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();
    btn.disabled = true;
    btn.textContent = "Enregistrement en cours...";

    try {
      const payload = {
        action: "creerInscription",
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
      };

      const res = await callBackend(payload);
      showAlert(res.message, "success");

      // Réinitialiser le formulaire aux valeurs par défaut
      form.reset();
      document.getElementById("fraisInscription").value = 15000;
      document.getElementById("fraisFormationFournitures").value = 75000;
      document.getElementById("fraisConnexes").value = 0;
      document.getElementById("montantVerse").value = 15000;
      document.getElementById("btnSupprimerPhoto").click();
      initFinanceCalculator();

      afficherRecuBanner(res.dossier);
    } catch (err) {
      showAlert(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Enregistrer l'inscription & Notifier le Patron";
    }
  });
}

/* --- Complément / Acompte / Solde --- */
function initComplementHandlers() {
  const btnSearch = document.getElementById("btnRechercherCandidat");
  const inputSearch = document.getElementById("searchCandidatInput");

  const lancerRecherche = async () => {
    hideAlert();
    try {
      const res = await callBackend({
        action: "rechercherCandidat",
        query: inputSearch.value.trim()
      });
      renderSearchResults(res.candidats || []);
    } catch (err) {
      showAlert(err.message, "error");
    }
  };

  btnSearch.addEventListener("click", lancerRecherche);
  inputSearch.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      lancerRecherche();
    }
  });

  // Bouton raccourci Acompte 50 000 FC
  document.querySelectorAll(".chip-btn[data-amount]").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.getElementById("montantComplement").value = chip.dataset.amount;
      updateComplementPreview();
    });
  });

  // Bouton raccourci Solder tout le reste
  document.getElementById("btnSolderTout").addEventListener("click", () => {
    if (!candidatSelectionneComplement) return;
    document.getElementById("montantComplement").value = candidatSelectionneComplement.resteAPayer;
    updateComplementPreview();
  });

  document.getElementById("montantComplement").addEventListener("input", updateComplementPreview);

  document.getElementById("formComplement").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!candidatSelectionneComplement) return;
    hideAlert();

    const btn = document.getElementById("btnSubmitComplement");
    btn.disabled = true;
    btn.textContent = "Validation du versement...";

    try {
      const montant = Number(document.getElementById("montantComplement").value) || 0;
      const res = await callBackend({
        action: "ajouterComplement",
        matricule: candidatSelectionneComplement.matricule,
        montantVerse: montant
      });

      showAlert(res.message, "success");
      afficherRecuBanner(res.dossier);
      document.getElementById("complementFormBox").classList.add("hidden");
      candidatSelectionneComplement = null;
      lancerRecherche();
    } catch (err) {
      showAlert(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Valider le complément & Générer le reçu PDF";
    }
  });
}

function renderSearchResults(liste) {
  const container = document.getElementById("searchResultsList");
  container.innerHTML = "";

  if (!liste.length) {
    container.innerHTML = `<p class="muted">Aucun candidat trouvé.</p>`;
    return;
  }

  liste.forEach((cand) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "candidate-tile";
    tile.innerHTML = `
      <strong>${cand.nomComplet}</strong>
      <small>${cand.matricule} • ${cand.formation}</small><br/>
      <small>Payé : <b>${formatFC(cand.totalPaye)}</b> | Reste : <b class="text-red">${formatFC(cand.resteAPayer)}</b></small>
    `;
    tile.addEventListener("click", () => selectionnerCandidatComplement(cand));
    container.appendChild(tile);
  });
}

function selectionnerCandidatComplement(cand) {
  candidatSelectionneComplement = cand;
  const box = document.getElementById("complementFormBox");
  box.classList.remove("hidden");

  document.getElementById("compMatricule").textContent = cand.matricule;
  document.getElementById("compNomComplet").textContent = cand.nomComplet;
  document.getElementById("compDetails").textContent =
    `${cand.formation} — Né(e) : ${cand.lieuNaissance || "-"} ${cand.dateNaissance || ""}`;

  const imgEl = document.getElementById("compPhoto");
  if (cand.photoBase64) {
    imgEl.src = cand.photoBase64;
    imgEl.classList.remove("hidden");
  } else {
    imgEl.classList.add("hidden");
  }

  document.getElementById("compTotal").textContent = formatFC(cand.totalAPayer);
  document.getElementById("compDejaPaye").textContent = formatFC(cand.totalPaye);
  document.getElementById("compResteActuel").textContent = formatFC(cand.resteAPayer);

  const inputMontant = document.getElementById("montantComplement");
  inputMontant.max = cand.resteAPayer;
  inputMontant.value = cand.resteAPayer >= 50000 ? 50000 : cand.resteAPayer;
  updateComplementPreview();
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function updateComplementPreview() {
  if (!candidatSelectionneComplement) return;
  const verse = Number(document.getElementById("montantComplement").value) || 0;
  const nouveauReste = Math.max(0, candidatSelectionneComplement.resteAPayer - verse);
  document.getElementById("compNouveauReste").textContent = formatFC(nouveauReste);
}

/* --- Espace Patron (PIN, Stats, Modification & Suppression) --- */
function initPatronHandlers() {
  document.getElementById("formPatronPin").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();
    const pin = document.getElementById("patronPinInput").value.trim();
    try {
      const res = await callBackend({ action: "dashboardPatron", pin: pin });
      patronPinActif = pin;
      patronDataCache = res;
      document.getElementById("patronLockCard").classList.add("hidden");
      document.getElementById("patronDashboard").classList.remove("hidden");
      renderPatronDashboard(res);
    } catch (err) {
      showAlert(err.message, "error");
    }
  });

  document.getElementById("btnVerrouillerPatron").addEventListener("click", () => {
    patronPinActif = "";
    patronDataCache = null;
    document.getElementById("patronPinInput").value = "";
    document.getElementById("patronDashboard").classList.add("hidden");
    document.getElementById("patronLockCard").classList.remove("hidden");
  });

  document.getElementById("btnActualiserPatron").addEventListener("click", () => {
    chargerDashboardPatron(document.getElementById("patronDateInput").value.trim());
  });

  document.getElementById("btnFiltrerDate").addEventListener("click", () => {
    chargerDashboardPatron(document.getElementById("patronDateInput").value.trim());
  });

  document.getElementById("btnVueJour").addEventListener("click", () => {
    vuePatronMode = "jour";
    document.getElementById("btnVueJour").className = "btn btn-sm btn-primary";
    document.getElementById("btnVueTous").className = "btn btn-sm btn-outline";
    if (patronDataCache) renderPatronTable(patronDataCache);
  });

  document.getElementById("btnVueTous").addEventListener("click", () => {
    vuePatronMode = "tous";
    document.getElementById("btnVueTous").className = "btn btn-sm btn-primary";
    document.getElementById("btnVueJour").className = "btn btn-sm btn-outline";
    if (patronDataCache) renderPatronTable(patronDataCache);
  });

  // Modale modification
  document.getElementById("btnCloseModal").addEventListener("click", () => {
    document.getElementById("modalEdit").classList.add("hidden");
  });

  document.getElementById("formEditCandidat").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();
    try {
      const res = await callBackend({
        action: "modifierCandidat",
        pin: patronPinActif,
        matricule: document.getElementById("editMatricule").value,
        nom: document.getElementById("editNom").value.trim(),
        prenom: document.getElementById("editPrenom").value.trim(),
        lieuNaissance: document.getElementById("editLieu").value.trim(),
        dateNaissance: document.getElementById("editDateNais").value.trim(),
        formation: document.getElementById("editFormation").value.trim(),
        totalPaye: Number(document.getElementById("editTotalPaye").value) || 0
      });
      document.getElementById("modalEdit").classList.add("hidden");
      showAlert(res.message, "success");
      chargerDashboardPatron(document.getElementById("patronDateInput").value.trim());
    } catch (err) {
      showAlert(err.message, "error");
    }
  });
}

async function chargerDashboardPatron(dateFiltre) {
  if (!patronPinActif) return;
  try {
    const res = await callBackend({
      action: "dashboardPatron",
      pin: patronPinActif,
      dateFiltre: dateFiltre || ""
    });
    patronDataCache = res;
    renderPatronDashboard(res);
  } catch (err) {
    showAlert(err.message, "error");
  }
}

function renderPatronDashboard(data) {
  document.getElementById("patronDateLabel").textContent = "Journée consultée : " + data.dateFiltre;
  document.getElementById("statEncaisseJour").textContent = formatFC(data.stats.totalEncaisseJour);
  document.getElementById("statNbJour").textContent =
    `${data.stats.nbInscritsJour} inscription(s) • ${data.stats.nbVersementsJour} versement(s)`;
  document.getElementById("statEncaisseGlobal").textContent = formatFC(data.stats.totalEncaisseGlobal);
  document.getElementById("statNbTotal").textContent = `${data.stats.nbCandidatsTotal} candidat(s) au total`;
  document.getElementById("statResteGlobal").textContent = formatFC(data.stats.totalResteAPayerGlobal);

  renderPatronTable(data);
}

function renderPatronTable(data) {
  const tbody = document.getElementById("patronTableBody");
  tbody.innerHTML = "";

  const rows = vuePatronMode === "jour" ? data.candidatsJour : data.tousCandidats;
  if (!rows || !rows.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="muted">Aucun enregistrement sur cette vue.</td></tr>`;
    return;
  }

  rows.forEach((c) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${c.matricule}</strong></td>
      <td>${c.nomComplet}</td>
      <td>${c.formation}</td>
      <td><strong class="text-blue">${formatFC(c.totalPaye)}</strong></td>
      <td><strong class="text-red">${formatFC(c.resteAPayer)}</strong></td>
      <td>${c.statutPaiement}</td>
      <td>${c.dateHeureCreation}</td>
      <td>
        <div class="action-btns">
          <button type="button" class="btn btn-outline btn-sm btn-edit">Modifier</button>
          <button type="button" class="btn btn-danger-outline btn-sm btn-del">Supprimer</button>
        </div>
      </td>
    `;

    tr.querySelector(".btn-edit").addEventListener("click", () => ouvrirModaleEdition(c));
    tr.querySelector(".btn-del").addEventListener("click", () => confirmerSuppression(c));
    tbody.appendChild(tr);
  });
}

function ouvrirModaleEdition(c) {
  document.getElementById("editMatricule").value = c.matricule;
  document.getElementById("editNom").value = c.nom;
  document.getElementById("editPrenom").value = c.prenom;
  document.getElementById("editLieu").value = c.lieuNaissance || "";
  document.getElementById("editDateNais").value = c.dateNaissance || "";
  document.getElementById("editFormation").value = c.formation || "";
  document.getElementById("editTotalPaye").value = c.totalPaye;
  document.getElementById("modalEdit").classList.remove("hidden");
}

async function confirmerSuppression(c) {
  const ok = window.confirm(`Supprimer définitivement le candidat ${c.nomComplet} (${c.matricule}) ?`);
  if (!ok) return;

  try {
    const res = await callBackend({
      action: "supprimerCandidat",
      pin: patronPinActif,
      matricule: c.matricule
    });
    showAlert(res.message, "success");
    chargerDashboardPatron(document.getElementById("patronDateInput").value.trim());
  } catch (err) {
    showAlert(err.message, "error");
  }
}

/* --- Reçu PDF Téléchargeable --- */
function initPdfBanner() {
  document.getElementById("btnFermerRecu").addEventListener("click", () => {
    document.getElementById("recuCard").classList.add("hidden");
  });
  document.getElementById("btnTelechargerPdf").addEventListener("click", () => {
    if (dernierDossierPourPdf) {
      genererRecuPdf(dernierDossierPourPdf);
    }
  });
}

function afficherRecuBanner(dossier) {
  dernierDossierPourPdf = dossier;
  document.getElementById("recuTitre").textContent =
    `Reçu disponible — ${dossier.nomComplet} (${dossier.matricule})`;
  document.getElementById("recuResume").textContent =
    `Versé ce jour : ${formatFC(dossier.montantDernierVersement)} | Total payé : ${formatFC(dossier.totalPaye)} | Reste à payer : ${formatFC(dossier.resteAPayer)}`;
  document.getElementById("recuCard").classList.remove("hidden");
}

function genererRecuPdf(d) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a5" });

  // Bandeau supérieur bleu K'OWACH ASBL
  doc.setFillColor(0, 34, 204);
  doc.rect(0, 0, 148, 24, "F");
  doc.setFillColor(230, 0, 0);
  doc.rect(0, 24, 148, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("CENTRE DE FORMATION PROFESSIONNELLE", 74, 9, { align: "center" });
  doc.setFontSize(11);
  doc.text("AUTO-ÉCOLE K'OWACH ASBL", 74, 15, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(ECOLE_INFO.telephones, 74, 21, { align: "center" });

  doc.setTextColor(20, 24, 36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("REÇU D'INSCRIPTION / PAIEMENT", 74, 34, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Matricule : ${d.matricule}`, 10, 43);
  doc.text(`Date/Heure : ${d.dateHeure}`, 10, 48);

  // Photo si disponible
  if (d.photoBase64 && d.photoBase64.startsWith("data:image/")) {
    try {
      doc.addImage(d.photoBase64, "JPEG", 112, 37, 26, 26);
    } catch (_) {}
  }

  let y = 57;
  const lignesInfos = [
    `Candidat : ${d.nomComplet}`,
    `Lieu & Date de naissance : ${d.lieuNaissance || "-"} | ${d.dateNaissance || "-"}`,
    `Formation : ${d.formation}`
  ];
  lignesInfos.forEach((line) => {
    doc.text(line, 10, y);
    y += 5.5;
  });

  y += 3;
  doc.setDrawColor(0, 34, 204);
  doc.line(10, y, 138, y);
  y += 6;

  doc.setFont("helvetica", "bold");
  doc.text("Détail financier (Francs Congolais) :", 10, y);
  y += 6;
  doc.setFont("helvetica", "normal");

  const lignesFin = [
    `Total formation (Inscription + Fournitures + Connexes) : ${formatFC(d.totalAPayer)}`,
    `Montant versé sur cette opération : ${formatFC(d.montantDernierVersement)}`,
    `Total déjà payé cumulé : ${formatFC(d.totalPaye)}`,
    `Reste à payer : ${formatFC(d.resteAPayer)}`,
    `Statut : ${d.statutPaiement}`
  ];
  lignesFin.forEach((line) => {
    doc.text(line, 10, y);
    y += 5.5;
  });

  y += 8;
  doc.setFontSize(8.5);
  doc.text("Signature / Cachet Secrétariat K'OWACH ASBL", 10, y);

  doc.save(`Recu_${d.matricule}_${d.nom}.pdf`);
}