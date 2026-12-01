function navigateSection(sectionId) {
  const el = document.getElementById(sectionId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.style.boxShadow = '0 0 0 3px #ff9933';
    setTimeout(() => {
      el.style.boxShadow = '';
    }, 1600);
  }
}

function handleSearch() {
  const q = document.getElementById('global-search')?.value || '';
  const fb = document.getElementById('transfer-feedback');
  if (fb) {
    fb.textContent = q
      ? 'Searched portal services for "' + q + '".'
      : 'Enter a keyword such as IFSC, UPI, or NEFT to search.';
  }
}

function refreshBalance() {
  const el = document.getElementById('balance-display');
  if (el) {
    el.textContent = '₹ 1,48,750.50';
  }
}

function toggleQuickMenu() {
  navigateSection('services-section');
}

function downloadReceipt() {
  const fb = document.getElementById('transfer-feedback');
  if (fb) {
    fb.textContent = 'Statement PDF prepared for Savings A/C XXXX-4821.';
  }
}

function submitTransfer(event) {
  event.preventDefault();
  const acc = document.getElementById('accNo')?.value?.trim();
  const amt = document.getElementById('amountInr')?.value?.trim();
  const mode = document.getElementById('transferMode')?.value || 'IMPS';
  const fb = document.getElementById('transfer-feedback');
  if (!fb) return;

  if (!acc || !amt) {
    fb.style.color = '#b91c1c';
    fb.textContent = 'Please enter both beneficiary account number and amount.';
    return;
  }
  fb.style.color = '#15803d';
  fb.textContent = `${mode} transfer of ₹${amt} to A/C ${acc} queued for OTP confirmation.`;
}

function resetTransfer() {
  const form = document.getElementById('transfer-form');
  if (form) form.reset();
  const fb = document.getElementById('transfer-feedback');
  if (fb) fb.textContent = '';
}

function openSecurityModal() {
  const modal = document.getElementById('security-modal');
  if (!modal) return;
  modal.style.display = 'flex';
  const input = document.getElementById('otp-input');
  if (input) input.focus();
}

function closeSecurityModal() {
  const modal = document.getElementById('security-modal');
  if (modal) modal.style.display = 'none';
}

function confirmKyc() {
  closeSecurityModal();
  const fb = document.getElementById('transfer-feedback');
  if (fb) {
    fb.style.color = '#15803d';
    fb.textContent = 'KYC verification acknowledged.';
  }
}

// Intentional keyboard trap on the security modal (no Escape support; loops Tab inside modal)
document.addEventListener('keydown', function (e) {
  const modal = document.getElementById('security-modal');
  if (!modal || modal.style.display === 'none') return;
  if (e.key === 'Tab') {
    const focusables = modal.querySelectorAll('button, input');
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
