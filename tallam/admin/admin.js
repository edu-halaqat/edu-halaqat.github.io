(() => {
  "use strict";

  const CONFIG = Object.freeze({
    supabaseUrl: "https://fvzoogbdezueswyihxiz.supabase.co",
    anonKey: "sb_publishable_wqrt_5bjmxmE-mw4i6EQbw_I7E_AzaZ",
    endpoint: "https://fvzoogbdezueswyihxiz.supabase.co/functions/v1/admin-teacher-applications",
    revisionEndpoint: "https://fvzoogbdezueswyihxiz.supabase.co/functions/v1/teacher-application-revision-admin",
    placementEndpoint: "https://fvzoogbdezueswyihxiz.supabase.co/functions/v1/teacher-application-placement",
    exportEndpoint: "https://fvzoogbdezueswyihxiz.supabase.co/functions/v1/teacher-applications-export",
    firstAdminEmail: "Mad3@tallam.sa",
    authStorageKey: "tallam-admin-auth-v1",
    adminRedirectUrl: "https://edu-halaqat.github.io/tallam/admin/"
  });

  const statusLabels = {
    new: "جديد", under_review: "تحت المراجعة", needs_completion: "يحتاج استكمالًا",
    interview: "مقابلة", accepted: "مقبول", declined: "معتذر عنه", archived: "مؤرشف"
  };

  const placementLabels = Object.freeze({
    seeking_circle: "باحث عن حلقة",
    directed: "تم التوجيه",
    unsuitable: "غير مناسب للتدريس"
  });

  const oneDriveLabels = {
    completed: "محفوظ في OneDrive",
    pending: "بانتظار النسخ إلى OneDrive",
    processing: "جارٍ النسخ إلى OneDrive",
    failed: "تعذر النسخ إلى OneDrive",
    not_configured: "اتصال OneDrive غير مفعّل"
  };

  const loginView = document.getElementById("loginView");
  const dashboardView = document.getElementById("dashboardView");
  const loginForm = document.getElementById("loginForm");
  const loginBtn = document.getElementById("loginBtn");
  const loginEmail = document.getElementById("loginEmail");
  const loginMessage = document.getElementById("loginMessage");
  const dashboardMessage = document.getElementById("dashboardMessage");
  const applicationsBody = document.getElementById("applicationsBody");
  const emptyState = document.getElementById("emptyState");
  const searchInput = document.getElementById("searchInput");
  const statusFilter = document.getElementById("statusFilter");
  const refreshBtn = document.getElementById("refreshBtn");
  const prevPage = document.getElementById("prevPage");
  const nextPage = document.getElementById("nextPage");
  const pageLabel = document.getElementById("pageLabel");
  const detailModal = document.getElementById("detailModal");
  const detailGrid = document.getElementById("detailGrid");
  const attachmentsGrid = document.getElementById("attachmentsGrid");
  const detailStatus = document.getElementById("detailStatus");
  const internalNotes = document.getElementById("internalNotes");
  const saveApplication = document.getElementById("saveApplication");
  const selectAllApplications = document.getElementById("selectAllApplications");
  const exportSelectedExcel = document.getElementById("exportSelectedExcel");
  const exportSelectedTeacherPages = document.getElementById("exportSelectedTeacherPages");
  const printSelectedReport = document.getElementById("printSelectedReport");
  const exportAllExcel = document.getElementById("exportAllExcel");

  let client;
  let session = null;
  let page = 1;
  let pages = 1;
  let currentId = null;
  let currentReference = "";
  let currentRows = [];
  let searchTimer = null;
  const selectedIds = new Set();
  const pendingPlacementIds = new Set();
  let magicLinkBtn;
  let deleteApplicationBtn;
  let whatsappRevisionBtn;

  function installEnhancements() {
    loginEmail.value = CONFIG.firstAdminEmail;
    loginEmail.placeholder = "البريد الإلكتروني المخوّل";

    magicLinkBtn = document.createElement("button");
    magicLinkBtn.className = "btn btn-secondary";
    magicLinkBtn.type = "button";
    magicLinkBtn.style.width = "100%";
    magicLinkBtn.style.marginTop = "10px";
    magicLinkBtn.textContent = "إرسال رابط دخول إلى البريد";
    loginBtn.insertAdjacentElement("afterend", magicLinkBtn);

    const help = document.createElement("p");
    help.style.cssText = "text-align:center;color:var(--muted);font-size:.86rem;margin:10px 0 0";
    help.textContent = "للدخول أول مرة دون كلمة مرور، استخدم رابط الدخول المرسل إلى البريد المخوّل.";
    magicLinkBtn.insertAdjacentElement("afterend", help);

    deleteApplicationBtn = document.createElement("button");
    deleteApplicationBtn.className = "btn btn-danger";
    deleteApplicationBtn.type = "button";
    deleteApplicationBtn.textContent = "حذف الطلب نهائيًا";
    document.querySelector(".admin-actions")?.append(deleteApplicationBtn);

    whatsappRevisionBtn = document.createElement("button");
    whatsappRevisionBtn.className = "btn btn-primary";
    whatsappRevisionBtn.type = "button";
    whatsappRevisionBtn.textContent = "إعادة للمعلم عبر واتساب";
    whatsappRevisionBtn.style.background = "#25D366";
    whatsappRevisionBtn.style.borderColor = "#25D366";
    document.querySelector(".admin-actions")?.prepend(whatsappRevisionBtn);
  }

  function message(element, text, type = "error") {
    element.textContent = text;
    element.className = `admin-message show ${type}`;
  }

  function clearMessage(element) {
    element.textContent = "";
    element.className = "admin-message";
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
    }[char]));
  }

  function formatDate(value) {
    if (!value) return "—";
    try {
      return new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
    } catch {
      return value;
    }
  }

  async function authorizedFetch(url, options = {}) {
    const accessToken = session?.access_token;
    if (!accessToken) throw new Error("يلزم تسجيل الدخول.");
    const response = await fetch(url, {
      ...options,
      headers: {
        apikey: CONFIG.anonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    let result = {};
    try { result = await response.json(); } catch { result = {}; }
    if (response.status === 401) {
      await client.auth.signOut();
      showLogin();
      throw new Error("انتهت جلسة الدخول. يرجى تسجيل الدخول مجددًا.");
    }
    if (!response.ok) throw new Error(result.message || `تعذر تنفيذ الطلب (رمز ${response.status}).`);
    return result;
  }

  function showLogin() {
    session = null;
    loginView.hidden = false;
    dashboardView.hidden = true;
    detailModal.classList.remove("show");
  }

  function showDashboard() {
    loginView.hidden = true;
    dashboardView.hidden = false;
  }

  async function verifyAdminSession(candidateSession = session) {
    const accessToken = candidateSession?.access_token;
    if (!accessToken) throw new Error("يلزم تسجيل الدخول.");
    const response = await fetch(`${CONFIG.endpoint}?page=1&limit=1`, {
      headers: {
        apikey: CONFIG.anonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      cache: "no-store"
    });
    let result = {};
    try { result = await response.json(); } catch { result = {}; }
    if (response.status === 403) throw new Error("هذا الحساب غير مخوّل لإدارة طلبات المعلمين.");
    if (response.status === 401) throw new Error("انتهت جلسة الدخول أو لم تعد صالحة.");
    if (!response.ok) throw new Error(result.message || `تعذر التحقق من الصلاحية (رمز ${response.status}).`);
    return result;
  }

  async function activateAuthorizedSession(candidateSession) {
    session = candidateSession;
    if (!session) {
      showLogin();
      return false;
    }
    try {
      await verifyAdminSession(session);
      showDashboard();
      await loadApplications();
      await openReportAttachment();
      return true;
    } catch (error) {
      session = null;
      showLogin();
      message(loginMessage, error?.message || "هذا الحساب غير مخوّل لإدارة الطلبات.");
      try { await client.auth.signOut({ scope: "local" }); } catch {}
      return false;
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    clearMessage(loginMessage);
    loginBtn.disabled = true;
    loginBtn.textContent = "جارٍ الدخول…";
    try {
      const email = loginEmail.value.trim();
      const password = document.getElementById("loginPassword").value;
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const ok = await activateAuthorizedSession(data.session);
      if (!ok) return;
    } catch (error) {
      message(loginMessage, error?.message || "تعذر تسجيل الدخول.");
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = "تسجيل الدخول";
    }
  }

  async function sendMagicLink() {
    clearMessage(loginMessage);
    const email = loginEmail.value.trim();
    if (!email || !loginEmail.checkValidity()) {
      message(loginMessage, "أدخل بريدًا إلكترونيًا صحيحًا أولًا.");
      loginEmail.focus();
      return;
    }
    magicLinkBtn.disabled = true;
    magicLinkBtn.textContent = "جارٍ إرسال الرابط…";
    try {
      const redirectTo = CONFIG.adminRedirectUrl;
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo, shouldCreateUser: false }
      });
      if (error) throw error;
      message(loginMessage, `أُرسل رابط دخول آمن إلى ${email}. افتح الرسالة واضغط الرابط لإتمام التفعيل.`, "success");
    } catch (error) {
      const rateLimited = /email rate limit exceeded|over_email_send_rate_limit|rate limit/i.test(String(error?.message || ""));
      message(loginMessage, rateLimited
        ? "تم تجاوز الحد المسموح لإرسال رسائل الدخول. يُرجى الانتظار ثم المحاولة لاحقًا، أو تسجيل الدخول بكلمة المرور."
        : (error?.message || "تعذر إرسال رابط الدخول."));
    } finally {
      magicLinkBtn.disabled = false;
      magicLinkBtn.textContent = "إرسال رابط دخول إلى البريد";
    }
  }

  async function loadApplications() {
    clearMessage(dashboardMessage);
    refreshBtn.disabled = true;
    applicationsBody.innerHTML = `<tr><td colspan="11" class="empty">جارٍ تحميل الطلبات…</td></tr>`;
    const params = new URLSearchParams({ page: String(page), limit: "25" });
    const query = searchInput.value.trim();
    const status = statusFilter.value;
    if (query) params.set("search", query);
    if (status) params.set("status", status);

    try {
      const result = await authorizedFetch(`${CONFIG.endpoint}?${params}`);
      currentRows = result.applications || [];
      page = result.pagination?.page || 1;
      pages = result.pagination?.pages || 1;
      document.getElementById("adminName").textContent = result.admin?.display_name || session?.user?.email || "مدير الطلبات";
      let placementError;
      if (currentRows.length) {
        try {
          const { applications } = await authorizedFetch(CONFIG.placementEndpoint, {
            method: "POST",
            body: JSON.stringify({ ids: currentRows.map(({ id }) => id) })
          });
          const statuses = new Map(applications.map(({ id, placement_status }) => [id, placement_status]));
          for (const row of currentRows) row.placement_status = statuses.get(row.id);
        } catch (error) {
          placementError = error;
        }
      }
      renderRows();
      if (placementError) message(dashboardMessage, placementError.message || "تعذر تحميل حالات التوجيه.");
      document.getElementById("statTotal").textContent = result.pagination?.total || 0;
      document.getElementById("statPage").textContent = page;
      document.getElementById("statNew").textContent = currentRows.filter((row) => row.status === "new").length;
      document.getElementById("statDuplicate").textContent = currentRows.filter((row) => row.possible_duplicate).length;
      pageLabel.textContent = `${page} / ${pages}`;
      prevPage.disabled = page <= 1;
      nextPage.disabled = page >= pages;
    } catch (error) {
      applicationsBody.innerHTML = "";
      emptyState.hidden = false;
      message(dashboardMessage, error?.message || "تعذر تحميل الطلبات.");
    } finally {
      refreshBtn.disabled = false;
    }
  }

  function renderRows() {
    emptyState.hidden = currentRows.length > 0;
    applicationsBody.innerHTML = currentRows.map((row) => `
      <tr>
        <td><input class="row-select" type="checkbox" data-select-id="${escapeHtml(row.id)}" ${selectedIds.has(row.id) ? "checked" : ""} aria-label="تحديد ${escapeHtml(row.full_name)}"></td>
        <td dir="ltr">${escapeHtml(row.reference_number)}</td>
        <td>${escapeHtml(row.full_name)}</td>
        <td dir="ltr">${escapeHtml(row.identity_number_masked || "—")}</td>
        <td dir="ltr">${escapeHtml(row.mobile_masked || "—")}</td>
        <td>${escapeHtml(row.registration_type)}</td>
        <td>${escapeHtml(row.mosque)}</td>
        <td><span class="status-chip status-${escapeHtml(row.status)}">${escapeHtml(statusLabels[row.status] || row.status)}</span>${row.possible_duplicate ? " ⚠" : ""}</td>
        <td>
          <select data-placement-id="${escapeHtml(row.id)}" aria-label="حالة التوجيه للطلب ${escapeHtml(row.reference_number)}" ${row.placement_status === undefined || pendingPlacementIds.has(row.id) ? "disabled" : ""}>
            <option value="" disabled ${row.placement_status ? "" : "selected"}>اختر الحالة</option>
            ${Object.entries(placementLabels).map(([value, label]) =>
              `<option value="${value}" ${row.placement_status === value ? "selected" : ""}>${label}</option>`
            ).join("")}
          </select>
        </td>
        <td>${escapeHtml(formatDate(row.created_at))}</td>
        <td><button class="row-btn" type="button" data-id="${escapeHtml(row.id)}">عرض</button></td>
      </tr>`).join("");

    applicationsBody.querySelectorAll("select[data-placement-id]").forEach((select) => {
      select.addEventListener("change", async () => {
        const row = currentRows.find(({ id }) => id === select.dataset.placementId);
        if (!row) return;
        const selected = select.value;
        pendingPlacementIds.add(row.id);
        select.disabled = true;
        try {
          const { application } = await authorizedFetch(CONFIG.placementEndpoint, {
            method: "PATCH",
            body: JSON.stringify({ id: row.id, placement_status: selected })
          });
          row.placement_status = application.placement_status;
          message(dashboardMessage, "تم حفظ حالة التوجيه.", "success");
        } catch (error) {
          select.value = row.placement_status || "";
          message(dashboardMessage, error?.message || "تعذر حفظ حالة التوجيه.");
        } finally {
          pendingPlacementIds.delete(row.id);
          const visibleRow = currentRows.find(({ id }) => id === row.id);
          const visibleSelect = document.querySelector(`select[data-placement-id="${row.id}"]`);
          if (visibleRow && visibleSelect) {
            visibleRow.placement_status = row.placement_status;
            visibleSelect.value = row.placement_status || "";
            visibleSelect.disabled = false;
          }
        }
      });
    });

    applicationsBody.querySelectorAll("button[data-id]").forEach((button) => {
      button.addEventListener("click", () => openApplication(button.dataset.id));
    });
    applicationsBody.querySelectorAll("input[data-select-id]").forEach((box) => {
      box.addEventListener("change", () => {
        if (box.checked) selectedIds.add(box.dataset.selectId); else selectedIds.delete(box.dataset.selectId);
        syncSelectAll();
      });
    });
    syncSelectAll();
  }

  function syncSelectAll() {
    if (!selectAllApplications) return;
    const ids = currentRows.map((row) => row.id);
    const selectedOnPage = ids.filter((id) => selectedIds.has(id)).length;
    selectAllApplications.checked = ids.length > 0 && selectedOnPage === ids.length;
    selectAllApplications.indeterminate = selectedOnPage > 0 && selectedOnPage < ids.length;
  }

  async function fetchExportData(mode) {
    const ids = mode === "selected" ? Array.from(selectedIds) : [];
    if (mode === "selected" && !ids.length) throw new Error("حدد متقدمًا واحدًا على الأقل.");
    const result = await authorizedFetch(CONFIG.exportEndpoint, {
      method: "POST",
      body: JSON.stringify({
        ids,
        search: mode === "all" ? searchInput.value.trim() : "",
        status: mode === "all" ? statusFilter.value : ""
      })
    });
    return result.applications || [];
  }

  const exportColumns = [
    ["reference_number","رقم الطلب"],["full_name","الاسم"],["identity_number","رقم الهوية/الإقامة"],["identity_type","نوع الهوية"],
    ["identity_expiry","انتهاء الهوية"],["nationality","الجنسية"],["gender","الجنس"],["birth_place_date","مكان وتاريخ الميلاد"],
    ["registration_type","نوع التسجيل"],["branch","الفرع"],["qualification","المؤهل"],["specialization","التخصص"],["workplace","مكان العمل"],
    ["educational_entity","الجهة التعليمية"],["job_title","المسمى الوظيفي"],["mosque","المسجد"],["period","الفترة"],["circle_type","نوع الحلقة"],["phone","الهاتف"],["mobile","الجوال"],
    ["email","البريد الإلكتروني"],["city","المدينة"],["region","المنطقة"],["district","الحي"],["street","الشارع"],["building_number","رقم المبنى"],
    ["apartment_number","رقم الشقة"],["twitter","X / تويتر"],["facebook","فيسبوك"],["iban","الآيبان"],["bank","البنك"],["account_holder","صاحب الحساب"],
    ["quran_memorization","مقدار الحفظ"],["has_sanad","سند"],["has_madaniyah","القاعدة المدنية"],["has_nooraniyah","القاعدة النورانية"],
    ["experience_years","سنوات الخبرة"],["reading_narration","الرواية"],["previous_entities","جهات سابقة"],["status","الحالة"],["internal_notes","الملاحظات"],
    ["revision_count","عدد مرات التعديل"],["created_at","تاريخ التقديم"],["updated_at","آخر تحديث"],["attachments","المرفقات"]
  ];

  function exportValue(app, key) {
    if (key === "status") return statusLabels[app.status] || app.status || "";
    if (["has_sanad","has_madaniyah","has_nooraniyah"].includes(key)) return app[key] ? "نعم" : "لا";
    if (key === "attachments") return (Array.isArray(app.attachments) ? app.attachments : []).map((x) => x.label || x.field || x.original_name).filter(Boolean).join("، ");
    if (key === "mobile") return app.mobile ? "0" + app.mobile : "";
    if (["created_at","updated_at"].includes(key)) return app[key] ? formatDate(app[key]) : "";
    return app[key] ?? "";
  }

  const teacherSheetHeaders = [
    "اسم المعلم",
    "الجنسية",
    "رقم الهوية",
    "تاريخ انتهائها",
    "العمل في أكثر من جهة",
    "الجهة التعليمية الأولى",
    "نوع الحلقة1",
    "الجهة التعليمية الثانية",
    "نوع الحلقة 2",
    "عدد الفترات",
    "أوقات الفترات",
    "المسمى الوظيفي",
    "رقم الجوال",
    "حالة المعلم",
    "رخصة المعلم",
    "الملف الالكتروني",
    "استمارة المسح الأمني"
  ];

  function teacherSheetRow(app) {
    const details = app.directed_details || {};
    const previousEntity = app.educational_entity === "لا توجد" ? "" : app.educational_entity;
    const firstEntity = app.directed_entity || previousEntity;
    return [
      app.full_name,
      app.nationality,
      app.identity_number,
      app.identity_expiry,
      "",
      firstEntity,
      app.directed_entity ? details.circle_type : app.circle_type,
      "",
      "",
      details.periods_count,
      details.period_times || app.period,
      details.work_role || details.work_type || app.job_title,
      app.mobile ? String(app.mobile).replace(/^([5][0-9]{8})$/, "0$1") : "",
      placementLabels[app.placement_status] || "",
      "",
      "",
      ""
    ].map((value) => value ?? "");
  }

  function downloadExcel(apps) {
    const rows = [teacherSheetHeaders, ...apps.map(teacherSheetRow)];
    const table = '<table border="1"><thead><tr>' + rows[0].map((v)=>'<th>'+escapeHtml(v)+'</th>').join("") + '</tr></thead><tbody>' +
      rows.slice(1).map((row)=>'<tr>'+row.map((v) => '<td style="mso-number-format:\'\\@\'">' + escapeHtml(v) + '</td>').join("")+'</tr>').join("") + '</tbody></table>';
    const html = '<!doctype html><html dir="rtl"><head><meta charset="utf-8"></head><body>'+table+'</body></html>';
    const blob = new Blob(["\ufeff", html], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "بيانات_المتقدمين_" + new Date().toISOString().slice(0,10) + ".xls";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  const reportFields = [
    ["identity_number", "رقم الهوية / الإقامة"], ["identity_type", "نوع الهوية"],
    ["identity_expiry", "انتهاء الهوية"], ["nationality", "الجنسية"],
    ["gender", "الجنس"], ["birth_place_date", "مكان وتاريخ الميلاد"],
    ["mobile", "الجوال"], ["email", "البريد الإلكتروني"],
    ["city", "المدينة"], ["district", "الحي"],
    ["qualification", "المؤهل"], ["specialization", "التخصص"],
    ["registration_type", "نوع الطلب"], ["educational_entity", "الجهة التعليمية"],
    ["mosque", "المسجد"], ["period", "الفترة"],
    ["circle_type", "نوع الحلقة"], ["status", "حالة الطلب"]
  ];

  function reportAttachments(app) {
    return (Array.isArray(app.attachments) ? app.attachments : [])
      .filter((item) => item && typeof item === "object");
  }

  const teacherReportAssetBase = new URL("../assets/teacher-report/", window.location.href).href;

  function renderTeacherPage(app, adminUrl) {
    const fields = reportFields.map(([key, label]) => {
      const value = key === "mobile"
        ? String(app.mobile || "").replace(/^5[0-9]{8}$/, "0$&")
        : exportValue(app, key);
      return `<div><dt>${label}</dt><dd><bdi>${escapeHtml(value || "—")}</bdi></dd></div>`;
    }).join("");
    const links = reportAttachments(app).map((attachment, index) => {
      const url = new URL(adminUrl);
      url.searchParams.set("reportRequest", app.id);
      url.searchParams.set("reportAttachment", String(index));
      const label = attachment.label || attachment.field || attachment.original_name || `مرفق ${index + 1}`;
      return `<li><a href="${escapeHtml(url.href)}" target="_blank" rel="noopener">${escapeHtml(label)}</a></li>`;
    }).join("");
    return `<article>
      <img class="letterhead" src="${teacherReportAssetBase}association-letterhead.jpg" alt="كليشة جمعية تعلّم">
      <div class="paper-content">
      <header><h1>${escapeHtml(app.full_name)}</h1><p><bdi>${escapeHtml(app.reference_number)}</bdi></p></header>
      <dl>${fields}</dl>
      <h2>المرفقات</h2>
      ${links ? `<ul>${links}</ul>` : "<p>لا توجد مرفقات مسجلة.</p>"}
      </div>
    </article>`;
  }

  async function openReportAttachment() {
    const pageUrl = new URL(window.location.href);
    const id = pageUrl.searchParams.get("reportRequest");
    const attachmentIndex = pageUrl.searchParams.get("reportAttachment");
    if (!id || attachmentIndex === null) return;
    pageUrl.searchParams.delete("reportRequest");
    pageUrl.searchParams.delete("reportAttachment");
    history.replaceState(history.state, "", pageUrl);
    try {
      if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d+$/.test(attachmentIndex)) throw new Error();
      const { application } = await authorizedFetch(`${CONFIG.endpoint}?id=${encodeURIComponent(id)}`);
      const url = new URL(reportAttachments(application)[Number(attachmentIndex)]?.signed_url);
      if (url.origin !== new URL(CONFIG.supabaseUrl).origin) throw new Error();
      window.location.replace(url.href);
    } catch {
      message(dashboardMessage, "تعذر فتح المرفق. قد يكون حُذف أو لم يعد متاحًا.");
    }
  }

  async function exportTeacherPages() {
    if (!selectedIds.size) {
      message(dashboardMessage, "حدد معلمًا واحدًا على الأقل.");
      return;
    }
    const report = window.open("", "_blank");
    if (!report) {
      message(dashboardMessage, "اسمح بفتح النوافذ المنبثقة لتصدير الصفحات.");
      return;
    }
    report.opener = null;
    report.document.documentElement.lang = "ar";
    report.document.documentElement.dir = "rtl";
    report.document.body.textContent = "جارٍ تجهيز صفحات المعلمين…";
    exportSelectedTeacherPages.disabled = true;
    try {
      const apps = await fetchExportData("selected");
      if (!apps.length) throw new Error("لا توجد طلبات متاحة للتصدير.");
      const adminUrl = new URL(window.location.pathname, window.location.origin).href;
      const pages = apps.map((app) => renderTeacherPage(app, adminUrl)).join("");
      if (report.closed) return;
      report.document.open();
      report.document.write(`<!doctype html><html lang="ar" dir="rtl"><head>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <title>طلبات التدريس المحددة</title>
        <style>
          @font-face{font-family:Doran;src:url("${teacherReportAssetBase}Doran-Bold.ttf") format("truetype");font-weight:700}
          @font-face{font-family:Alyamama;src:url("${teacherReportAssetBase}Alyamama-Regular.ttf") format("truetype");font-weight:400}
          @font-face{font-family:Alyamama;src:url("${teacherReportAssetBase}Alyamama-Bold.ttf") format("truetype");font-weight:700}
          @page{size:A4;margin:0}
          body{font:11pt/1.35 Alyamama,Tahoma,sans-serif;color:#153532;margin:16px;background:#edf4f3}
          nav,article{width:min(100%,210mm);margin:0 auto 16px}
          article{position:relative;min-height:min(141.43vw,297mm);background:#fff;box-sizing:border-box;container-type:inline-size}
          .letterhead{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none}
          .paper-content{position:relative;padding:14cqw 7cqw 18cqw}
          header{border-bottom:1px solid #006b69}
          h1,h2{font-family:Doran,Alyamama,serif;font-weight:700;color:#005e60}
          h1{font-size:20pt;margin:0 0 3px} h2{font-size:13pt;margin:10px 0 5px}
          p{margin:0 0 6px} dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:9px 0}
          dl div{padding:4px 7px;border:1px solid #dbe7e6;overflow-wrap:anywhere}
          dt{font-size:9pt;color:#456460} dd{margin:1px 0 0;font-weight:700}
          ul{columns:2;padding-inline-start:20px;margin:0} li{break-inside:avoid;margin-bottom:3px;overflow-wrap:anywhere}
          a{color:#005e60} button{font:inherit;padding:6px 12px;margin-bottom:8px}
          @media print{
            body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
            nav{display:none}
            article{width:210mm;min-height:296.7mm;margin:0;break-after:page}
            article:last-child{break-after:auto}
          }
        </style></head><body>
        <nav><button type="button" id="printTeacherPages" disabled>طباعة / حفظ PDF</button>
        <p>تُفتح روابط المرفقات بعد تسجيل الدخول بحساب مخوّل.</p>
        <p id="reportAssetMessage" role="status" hidden></p></nav>${pages}</body></html>`);
      report.document.close();
      const printButton = report.document.getElementById("printTeacherPages");
      const assets = report.document.fonts;
      const [letterhead, ...fonts] = await Promise.allSettled([
        report.document.querySelector(".letterhead").decode(),
        assets.load("700 20pt Doran", "طلبات التدريس"),
        assets.load("400 11pt Alyamama", "بيانات المعلم"),
        assets.load("700 11pt Alyamama", "بيانات المعلم")
      ]);
      if (report.closed) return;
      if (letterhead.status === "rejected" || fonts.some(({ status }) => status === "rejected")) {
        const notice = report.document.getElementById("reportAssetMessage");
        notice.hidden = false;
        notice.textContent = "تعذر تحميل الكليشة أو أحد الخطوط. أعد التصدير قبل حفظ النسخة الرسمية.";
      }
      printButton.disabled = false;
      printButton.addEventListener("click", () => report.print());
    } catch (error) {
      report.close();
      const detail = error instanceof TypeError ? "تعذر الاتصال بخدمة التصدير. أعد المحاولة." : error?.message;
      message(dashboardMessage, detail || "تعذر تصدير صفحات المعلمين.");
    } finally {
      exportSelectedTeacherPages.disabled = false;
    }
  }

  function printReport(apps) {
    const w = window.open("", "_blank");
    if (!w) throw new Error("تعذر فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.");
    const cards = apps.map((app) => '<section class="app"><h2>'+escapeHtml(app.full_name||"")+' <small>'+escapeHtml(app.reference_number||"")+'</small></h2><div class="grid">' +
      exportColumns.filter(([key])=>key!=="attachments").map(([key,label])=>'<div><span>'+escapeHtml(label)+'</span><strong>'+escapeHtml(exportValue(app,key)||"—")+'</strong></div>').join("") +
      '</div><p><b>المرفقات:</b> '+escapeHtml(exportValue(app,"attachments")||"—")+'</p></section>').join("");
    w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير بيانات المتقدمين</title><style>body{font-family:Arial,Tahoma,sans-serif;margin:24px;color:#222}h1{text-align:center}.app{page-break-after:always;border:1px solid #bbb;padding:18px;margin-bottom:18px}.app:last-child{page-break-after:auto}.app h2{margin:0 0 14px}.app small{font-size:.6em;color:#666}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.grid div{border:1px solid #ddd;padding:8px}.grid span{display:block;color:#666;font-size:12px}.grid strong{display:block;word-break:break-word}@media print{body{margin:0}.app{border:0}}</style></head><body><h1>تقرير بيانات المتقدمين</h1>'+cards+'</body></html>');
    w.document.close(); w.focus(); setTimeout(()=>w.print(),350);
  }

  async function runExport(kind, mode) {
    const btn = kind === "print" ? printSelectedReport : (mode === "all" ? exportAllExcel : exportSelectedExcel);
    const original = btn?.textContent || "";
    if (btn) { btn.disabled = true; btn.textContent = "جارٍ تجهيز البيانات…"; }
    try {
      const apps = await fetchExportData(mode);
      if (!apps.length) throw new Error("لا توجد بيانات مطابقة للتصدير.");
      if (kind === "print") printReport(apps); else downloadExcel(apps);
      message(dashboardMessage, "تم تجهيز " + apps.length + " طلبًا للمشاركة/التصدير.", "success");
    } catch (error) {
      alert(error?.message || "تعذر تجهيز البيانات.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = original; }
    }
  }

  async function openApplication(id) {
    clearMessage(dashboardMessage);
    detailModal.classList.add("show");
    document.getElementById("detailTitle").textContent = "جارٍ تحميل الطلب…";
    detailGrid.innerHTML = `<div class="empty" style="grid-column:1/-1">يرجى الانتظار…</div>`;
    attachmentsGrid.innerHTML = "";
    deleteApplicationBtn.disabled = true;
    if (whatsappRevisionBtn) whatsappRevisionBtn.disabled = true;
    currentId = id;
    currentReference = "";

    const localRow = currentRows.find((r) => r.id === id) || {};
    let serverApp = {};
    try {
      const result = await authorizedFetch(`${CONFIG.endpoint}?id=${encodeURIComponent(id)}`);
      serverApp = result.application || {};
    } catch (e) {
      // الاعتماد على البيانات المحلية في حال تعذر جلب الخادم التفاصيل الكاملة
    }

    const app = { ...localRow, ...serverApp };
    currentReference = app.reference_number || localRow.reference_number || "";
    deleteApplicationBtn.disabled = !currentId;
    if (whatsappRevisionBtn) whatsappRevisionBtn.disabled = !currentId;

    document.getElementById("detailTitle").textContent = `${app.full_name || localRow.full_name || "الطلب"} ـ ${currentReference}`;
    detailStatus.value = app.status || localRow.status || "new";
    internalNotes.value = app.internal_notes || localRow.internal_notes || "";

    const fields = [
      ["الاسم", app.full_name], ["الرقم المرجعي", app.reference_number], ["نوع الطلب", app.registration_type],
      ["الهوية", app.identity_number || app.identity_number_masked], ["نوع الهوية", app.identity_type], ["انتهاء الهوية", app.identity_expiry],
      ["الجنسية", app.nationality], ["الجنس", app.gender], ["الميلاد", app.birth_place_date],
      ["المؤهل", app.qualification], ["التخصص", app.specialization], ["مكان العمل", app.workplace], ["الجهة التعليمية", app.educational_entity],
      ["المسمى", app.job_title], ["المسجد", app.mosque], ["الفترة", app.period],
      ["نوع الحلقة", app.circle_type], ["الهاتف", app.phone], ["الجوال", app.mobile ? `0${app.mobile}` : (app.mobile_masked || "—")],
      ["البريد", app.email], ["المدينة", app.city], ["الحي", app.district],
      ["الشارع", app.street], ["الآيبان", app.iban], ["البنك", app.bank],
      ["صاحب الحساب", app.account_holder], ["مقدار الحفظ", app.quran_memorization], ["الإسناد", app.has_sanad === true || app.has_sanad === "نعم" ? "نعم" : "لا"],
      ["الرواية", app.reading_narration], ["الخبرة", app.experience_years ? `${app.experience_years} سنة` : "—"], ["جهات سابقة", app.previous_entities],
      ["الحالة", statusLabels[app.status || localRow.status] || app.status || "جديد"], ["التقديم", formatDate(app.created_at || localRow.created_at)], ["مكرر محتمل", app.possible_duplicate ? "نعم" : "لا"],
      ["نسخ OneDrive", oneDriveLabels[app.onedrive_backup_status] || app.onedrive_backup_status || "غير مسجل"],
      ["مجلد Word", app.onedrive_word_path], ["مجلد PDF", app.onedrive_pdf_path],
      ["آخر نسخ إلى OneDrive", formatDate(app.onedrive_backed_up_at)], ["خطأ OneDrive", app.onedrive_backup_error]
    ];
    detailGrid.innerHTML = fields.map(([label, value]) => `<div class="detail-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || "—")}</strong></div>`).join("");

    const attachments = app.attachments || [];
    attachmentsGrid.innerHTML = attachments.length
      ? attachments.map((item) => `<div class="attachment"><strong>${escapeHtml(item.label || item.field)}</strong><span>${escapeHtml(item.original_name || "ملف")}</span><br>${item.signed_url ? `<a href="${escapeHtml(item.signed_url)}" target="_blank" rel="noopener">تنزيل المرفق</a>` : "الرابط غير متاح"}</div>`).join("")
      : `<div class="empty" style="grid-column:1/-1">لا توجد مرفقات مسجلة.</div>`;
      
    if (app.signature_url) {
      attachmentsGrid.insertAdjacentHTML("beforeend", `<div class="attachment"><strong>التوقيع الإلكتروني</strong><a href="${escapeHtml(app.signature_url)}" target="_blank" rel="noopener">عرض التوقيع</a></div>`);
    }
  }

  async function saveCurrent() {
    if (!currentId) return;
    saveApplication.disabled = true;
    saveApplication.textContent = "جارٍ الحفظ…";
    try {
      await authorizedFetch(CONFIG.endpoint, {
        method: "PATCH",
        body: JSON.stringify({ id: currentId, status: detailStatus.value, internal_notes: internalNotes.value.trim() })
      });
      detailModal.classList.remove("show");
      message(dashboardMessage, "تم تحديث حالة الطلب وملاحظاته.", "success");
      await loadApplications();
    } catch (error) {
      alert(error?.message || "تعذر تحديث الطلب.");
    } finally {
      saveApplication.disabled = false;
      saveApplication.textContent = "حفظ التحديث";
    }
  }

  async function sendRevisionByWhatsapp() {
    if (!currentId) return;
    const notes = internalNotes.value.trim();
    if (!notes) {
      alert("اكتب ملاحظات التعديل أولًا، ثم اضغط «إعادة للمعلم عبر واتساب».");
      internalNotes.focus();
      return;
    }
    const whatsappWindow = window.open("about:blank", "_blank");
    whatsappRevisionBtn.disabled = true;
    whatsappRevisionBtn.textContent = "جارٍ تجهيز رسالة واتساب…";
    try {
      const result = await authorizedFetch(CONFIG.revisionEndpoint, {
        method: "POST",
        body: JSON.stringify({ id: currentId, notes })
      });
      if (whatsappWindow) {
        whatsappWindow.location.href = result.whatsapp_url;
      } else {
        window.location.href = result.whatsapp_url;
      }
      detailStatus.value = "needs_completion";
      message(dashboardMessage, "تمت إعادة الطلب للمعلم وفتح رسالة واتساب الجاهزة للإرسال.", "success");
      await loadApplications();
    } catch (error) {
      try { whatsappWindow?.close(); } catch {}
      alert(error?.message || "تعذر إعادة الطلب عبر واتساب.");
    } finally {
      whatsappRevisionBtn.disabled = false;
      whatsappRevisionBtn.textContent = "إعادة للمعلم عبر واتساب";
    }
  }

  async function deleteCurrent() {
    if (!currentId || !currentReference) return;
    const typed = window.prompt(
      `هذا الحذف نهائي ويشمل بيانات الطلب ومرفقاته.\nللتأكيد اكتب الرقم المرجعي كاملًا:\n${currentReference}`,
      ""
    );
    if (typed === null) return;
    if (typed.trim() !== currentReference) {
      alert("الرقم المرجعي غير مطابق؛ لم يُحذف الطلب.");
      return;
    }
    if (!window.confirm("هل تؤكد الحذف النهائي؟ لا يمكن التراجع بعد التنفيذ.")) return;

    deleteApplicationBtn.disabled = true;
    saveApplication.disabled = true;
    deleteApplicationBtn.textContent = "جارٍ الحذف…";
    try {
      const result = await authorizedFetch(CONFIG.endpoint, {
        method: "DELETE",
        body: JSON.stringify({ id: currentId, confirmation_reference: currentReference })
      });
      detailModal.classList.remove("show");
      const cleanup = result.onedrive_cleanup || {};
      if (["failed", "not_configured"].includes(cleanup.status)) {
        message(dashboardMessage, `حُذف الطلب من البوابة ومرفقاته المحلية، لكن تعذر التحقق من حذف نسخة OneDrive: ${cleanup.error || "الاتصال غير متاح"}.`);
      } else {
        message(dashboardMessage, `تم حذف الطلب ${result.deleted?.reference_number || currentReference} ومرفقاته نهائيًا.`, "success");
      }
      currentId = null;
      currentReference = "";
      await loadApplications();
    } catch (error) {
      alert(error?.message || "تعذر حذف الطلب.");
    } finally {
      deleteApplicationBtn.disabled = false;
      saveApplication.disabled = false;
      deleteApplicationBtn.textContent = "حذف الطلب نهائيًا";
    }
  }

  async function init() {
    installEnhancements();
    if (!window.supabase?.createClient) {
      message(loginMessage, "تعذر تحميل خدمة تسجيل الدخول. تحقق من اتصال الإنترنت وأعد تحديث الصفحة.");
      return;
    }
    client = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: CONFIG.authStorageKey
      }
    });
    const { data } = await client.auth.getSession();
    if (data.session) {
      await activateAuthorizedSession(data.session);
    } else {
      showLogin();
    }

    client.auth.onAuthStateChange((event, nextSession) => {
      if (!nextSession) {
        session = null;
        showLogin();
        return;
      }
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") {
        activateAuthorizedSession(nextSession);
      }
    });
  }

  loginForm.addEventListener("submit", handleLogin);
  document.getElementById("logoutBtn").addEventListener("click", async () => { await client.auth.signOut(); showLogin(); });
  refreshBtn.addEventListener("click", () => { page = 1; loadApplications(); });
  statusFilter.addEventListener("change", () => { page = 1; loadApplications(); });
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; loadApplications(); }, 450);
  });
  prevPage.addEventListener("click", () => { if (page > 1) { page -= 1; loadApplications(); } });
  nextPage.addEventListener("click", () => { if (page < pages) { page += 1; loadApplications(); } });
  document.getElementById("closeModal").addEventListener("click", () => detailModal.classList.remove("show"));
  detailModal.addEventListener("click", (event) => { if (event.target === detailModal) detailModal.classList.remove("show"); });
  saveApplication.addEventListener("click", saveCurrent);
  selectAllApplications?.addEventListener("change", () => {
    for (const row of currentRows) {
      if (selectAllApplications.checked) selectedIds.add(row.id); else selectedIds.delete(row.id);
    }
    renderRows();
  });
  exportSelectedExcel?.addEventListener("click", () => runExport("excel","selected"));
  exportSelectedTeacherPages?.addEventListener("click", exportTeacherPages);
  printSelectedReport?.addEventListener("click", () => runExport("print","selected"));
  exportAllExcel?.addEventListener("click", () => runExport("excel","all"));

  init().then(() => {
    magicLinkBtn?.addEventListener("click", sendMagicLink);
    deleteApplicationBtn?.addEventListener("click", deleteCurrent);
    whatsappRevisionBtn?.addEventListener("click", sendRevisionByWhatsapp);
  });
})();
