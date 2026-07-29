/**
 * Frontend app for x402 Resume Scorer.
 *
 * This page calls POST /analyze directly.
 * The server returns HTTP 402 first; in a browser context without the x402
 * client library, we display the 402 step visually and then guide the user
 * to use the CLI client (or a wallet) for payment, then retry.
 *
 * For full automated payment in the browser, the user would integrate
 * @x402/fetch in a bundled JS app — this demo shows the flow clearly.
 */

// ── DOM refs ────────────────────────────────────────────────────────────────
const resumeFileInput   = document.getElementById('resumeFile');
const resumeTextarea    = document.getElementById('resumeText');
const jobDescTextarea   = document.getElementById('jobDesc');
const serverUrlInput    = document.getElementById('serverUrl');
const analyzeBtn        = document.getElementById('analyzeBtn');
const btnText           = document.getElementById('btnText');
const btnSpinner        = document.getElementById('btnSpinner');
const statusBox         = document.getElementById('statusBox');
const statusIcon        = document.getElementById('statusIcon');
const statusText        = document.getElementById('statusText');
const resultsPanel      = document.getElementById('resultsPanel');
const inputCard         = document.getElementById('inputCard');
const uploadArea        = document.getElementById('uploadArea');
const uploadPlaceholder = document.getElementById('uploadPlaceholder');
const uploadPreview     = document.getElementById('uploadPreview');
const uploadFileName    = document.getElementById('uploadFileName');
const clearFileBtn      = document.getElementById('clearFile');
const resetBtn          = document.getElementById('resetBtn');

// Flow step elements
const steps = [1,2,3,4].map(n => document.getElementById(`step${n}`));

// Result elements
const scoreValueEl   = document.getElementById('scoreValue');
const ringFill       = document.getElementById('ringFill');
const recommendEl    = document.getElementById('recommendation');
const interviewEl    = document.getElementById('interviewProb');
const experienceEl   = document.getElementById('experienceFit');
const summaryEl      = document.getElementById('summary');
const matchedEl      = document.getElementById('matchedSkills');
const missingEl      = document.getElementById('missingSkills');
const softEl         = document.getElementById('softSkills');
const probFill       = document.getElementById('probFill');
const probLabel      = document.getElementById('probLabel');
const improvementsEl = document.getElementById('improvements');

// ── File upload handling ─────────────────────────────────────────────────────
let fileBase64 = null;

resumeFileInput.addEventListener('change', async () => {
  const file = resumeFileInput.files[0];
  if (!file) return;
  fileBase64 = await toBase64(file);
  uploadPlaceholder.classList.add('hidden');
  uploadPreview.classList.remove('hidden');
  uploadFileName.textContent = file.name;
  // Clear the textarea when a file is chosen
  resumeTextarea.value = '';
});

clearFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  fileBase64 = null;
  resumeFileInput.value = '';
  uploadPreview.classList.add('hidden');
  uploadPlaceholder.classList.remove('hidden');
});

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // Strip the data URL prefix (e.g. "data:application/pdf;base64,")
      const result = reader.result;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── Flow step helpers ────────────────────────────────────────────────────────
function setStep(active) {
  steps.forEach((el, i) => {
    el.classList.remove('step--active', 'step--done');
    if (i + 1 < active) el.classList.add('step--done');
    else if (i + 1 === active) el.classList.add('step--active');
  });
}

// ── Status helper ────────────────────────────────────────────────────────────
function showStatus(type, icon, text) {
  statusBox.className = `status-box status-box--${type}`;
  statusIcon.textContent = icon;
  statusText.textContent = text;
  statusBox.classList.remove('hidden');
}
function hideStatus() { statusBox.classList.add('hidden'); }

// ── Loading state ────────────────────────────────────────────────────────────
function setLoading(loading) {
  analyzeBtn.disabled = loading;
  btnText.classList.toggle('hidden', loading);
  btnSpinner.classList.toggle('hidden', !loading);
}

// ── Main analyze flow ────────────────────────────────────────────────────────
analyzeBtn.addEventListener('click', async () => {
  hideStatus();

  // Collect resume input: file takes priority over pasted text
  const resume = fileBase64 || resumeTextarea.value.trim();
  const jobDescription = jobDescTextarea.value.trim();
  const serverUrl = serverUrlInput.value.trim().replace(/\/$/, '');

  if (!resume) {
    showStatus('error', '⚠️', 'Please upload a resume file or paste your resume text.');
    return;
  }
  if (!jobDescription) {
    showStatus('error', '⚠️', 'Please paste a job description.');
    return;
  }

  setLoading(true);
  setStep(2);
  showStatus('info', '🔄', 'Sending request to server...');

  let response;
  try {
    response = await fetch(`${serverUrl}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume, jobDescription }),
    });
  } catch (err) {
    setLoading(false);
    setStep(1);
    showStatus('error', '❌', `Network error: ${err.message}. Is the server running?`);
    return;
  }

  // HTTP 402 — expected on first request without payment
  if (response.status === 402) {
    setStep(3);
    let paymentInfo = '';
    try {
      const body = await response.json();
      const accepts = body?.accepts?.[0];
      if (accepts) {
        paymentInfo = ` | Pay ${accepts.price} ${accepts.network?.split(':')[0]?.toUpperCase() ?? ''} to ${accepts.payTo?.slice(0,8)}...`;
      }
    } catch { /* ignore */ }

    showStatus('info', '💳',
      `HTTP 402 Payment Required received.${paymentInfo} ` +
      `Run the CLI client to complete payment automatically: pnpm start`
    );
    setLoading(false);
    return;
  }

  if (!response.ok) {
    setLoading(false);
    setStep(1);
    let msg = `HTTP ${response.status}`;
    try { const b = await response.json(); msg += `: ${b.error || JSON.stringify(b)}`; } catch { }
    showStatus('error', '❌', msg);
    return;
  }

  // Success — parse and render results
  let data;
  try {
    data = await response.json();
  } catch {
    setLoading(false);
    showStatus('error', '❌', 'Server returned invalid JSON.');
    return;
  }

  setLoading(false);
  setStep(4);
  hideStatus();
  renderResults(data);
});

// ── Render results ───────────────────────────────────────────────────────────
function renderResults(data) {
  // Score ring
  const score = Math.min(100, Math.max(0, Number(data.matchScore) || 0));
  scoreValueEl.textContent = score;
  // SVG circumference = 2π×50 ≈ 314
  const offset = 314 - (314 * score / 100);
  setTimeout(() => { ringFill.style.strokeDashoffset = offset; }, 100);

  // Color ring by score
  if (score >= 80) ringFill.style.stroke = '#00d4aa';
  else if (score >= 60) ringFill.style.stroke = '#f5a623';
  else ringFill.style.stroke = '#ff5f72';

  // Meta cards
  recommendEl.textContent = data.recommendation || '--';
  interviewEl.textContent = data.interviewProbability || '--';
  experienceEl.textContent = data.experienceFit || '--';

  // Summary
  summaryEl.textContent = data.summary || '';

  // Skills
  renderSkills(matchedEl, data.technicalSkills?.matched, 'match');
  renderSkills(missingEl, data.technicalSkills?.missing, 'missing');
  renderSkills(softEl, data.softSkills, 'soft');

  // Interview probability bar
  const prob = parseInt(data.interviewProbability, 10) || 0;
  probLabel.textContent = data.interviewProbability || '--';
  setTimeout(() => { probFill.style.width = `${prob}%`; }, 150);

  // Improvements
  improvementsEl.innerHTML = '';
  (data.improvements || []).forEach(item => {
    const li = document.createElement('li');
    li.textContent = item;
    improvementsEl.appendChild(li);
  });

  // Show results, hide input
  inputCard.classList.add('hidden');
  resultsPanel.classList.remove('hidden');
  resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderSkills(container, skills, type) {
  container.innerHTML = '';
  if (!skills || skills.length === 0) {
    const el = document.createElement('span');
    el.className = 'skill-empty';
    el.textContent = 'None';
    container.appendChild(el);
    return;
  }
  skills.forEach(skill => {
    const tag = document.createElement('span');
    tag.className = `skill-tag skill-tag--${type}`;
    tag.textContent = skill;
    container.appendChild(tag);
  });
}

// ── Reset ────────────────────────────────────────────────────────────────────
resetBtn.addEventListener('click', () => {
  resultsPanel.classList.add('hidden');
  inputCard.classList.remove('hidden');
  hideStatus();
  setStep(1);
  // Reset ring
  ringFill.style.strokeDashoffset = 314;
  probFill.style.width = '0%';
});
