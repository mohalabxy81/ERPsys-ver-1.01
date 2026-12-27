(function () {
  "use strict";

  const ALL_FEATURES = [
    "projects","wbs","boq","schedule_cpm","primavera_sync","estimation",
    "pricing_bbs","catalog","suppliers","subcontracts","procurement",
    "inventory","finance","field_ops","zatca_einvoice","smart_insights",
    "backups","api_integrations"
  ];

  const NAV_SECTIONS = [
    { id: "overview", ar: "نظرة عامة", en: "Overview" },
    { id: "customers", ar: "الشركات والعملاء", en: "Customer Companies" },
    { id: "licenses", ar: "التراخيص", en: "Licenses" },
    { id: "subscriptions", ar: "الاشتراكات", en: "Subscriptions" },
    { id: "activations", ar: "التفعيلات والخوادم", en: "Activations & Servers" },
    { id: "recovery", ar: "استعادة التراخيص", en: "License Recovery" },
    { id: "migrations", ar: "طلبات النقل", en: "Migration Requests" },
    { id: "releases", ar: "الإصدارات والتحديثات", en: "Software Releases" },
    { id: "billing", ar: "الفواتير", en: "Billing & Invoices" },
    { id: "payments", ar: "المدفوعات", en: "Payments" },
    { id: "support", ar: "مركز الدعم", en: "Support Center" },
    { id: "security", ar: "الأحداث الأمنية", en: "Security Events" },
    { id: "audit", ar: "سجل التدقيق", en: "Audit Logs" },
    { id: "staff", ar: "مستخدمو المزوّد", en: "Vendor Users" },
    { id: "roles", ar: "الأدوار والصلاحيات", en: "Roles & Permissions" },
    { id: "config", ar: "إعدادات المنصة", en: "System Configuration" },
    { id: "keys", ar: "المفاتيح العامة", en: "Public Keys" },
    { id: "session", ar: "الجلسة والأمان", en: "Session & MFA" }
  ];

  let state = {
    lang: "ar",
    theme: "dark",
    active: "overview",
    user: null,
    navFilter: ""
  };

  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === "className") node.className = v;
        else if (k === "text") node.textContent = String(v ?? "");
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of Array.isArray(children) ? children : [children]) {
        if (ch === null || ch === undefined || ch === false) continue;
        node.appendChild(typeof ch === "string" ? document.createTextNode(ch) : ch);
      }
    }
    return node;
  }

  function t(ar, en) { return state.lang === "ar" ? ar : en; }

  function showToast(msg, isError) {
    const bar = document.getElementById("toast-bar");
    bar.textContent = msg;
    bar.className = isError ? "alert alert-error" : "alert alert-ok";
    clearTimeout(bar._timer);
    bar._timer = setTimeout(() => bar.classList.add("hidden"), 5000);
  }

  async function api(path, opts) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: opts && opts.body ? { "Content-Type": "application/json" } : undefined,
      ...opts
    });
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text }; }
    if (!res.ok) {
      const err = new Error(data.error || ("HTTP " + res.status));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function statusBadge(val) {
    const s = String(val || "");
    let cls = "badge";
    if (["ACTIVE","PAID","APPROVED","ISSUED","LOW"].includes(s)) cls = "badge badge-ok";
    else if (["PENDING","GRACE_PERIOD","SUSPENDED","PAST_DUE","MEDIUM","INFO_REQUIRED","HIGH"].includes(s)) cls = "badge badge-warn";
    else if (["REVOKED","REJECTED","EXPIRED","CRITICAL","LOST","OVERDUE","URGENT"].includes(s)) cls = "badge badge-danger";
    else if (["SUPERSEDED","PERPETUAL","STABLE","SECURITY"].includes(s)) cls = "badge badge-info";
    return el("span", { className: cls, text: s });
  }

  function makeTable(headers, rows) {
    const wrap = el("div", { className: "table-wrap" });
    const table = el("table");
    table.appendChild(el("thead", null, el("tr", null, headers.map((h) => el("th", { text: h })))));
    const tbody = el("tbody");
    if (!rows.length) {
      tbody.appendChild(el("tr", null, el("td", { colspan: String(headers.length), className: "muted", text: t("لا توجد بيانات حتى الآن.", "No records yet.") })));
    } else {
      for (const r of rows) {
        tbody.appendChild(el("tr", null, r.map((cell) => el("td", null, cell instanceof Node ? cell : String(cell ?? "—")))));
      }
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function applyLocaleAndTheme() {
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === "ar" ? "rtl" : "ltr";
    document.body.classList.toggle("theme-light", state.theme === "light");
    document.getElementById("lang-toggle").textContent = state.lang === "ar" ? "EN" : "عربي";
    document.getElementById("theme-toggle").textContent = state.theme === "dark" ? "Light" : "Dark";
    document.getElementById("refresh-btn").textContent = t("تحديث", "Refresh");
    document.getElementById("logout-btn").textContent = t("خروج", "Sign Out");
    document.getElementById("nav-search").placeholder = t("بحث في الأقسام...", "Search sections...");
    renderNav();
  }

  function renderNav() {
    const nav = document.getElementById("sidebar-nav");
    nav.innerHTML = "";
    const q = state.navFilter.trim().toLowerCase();
    for (const item of NAV_SECTIONS) {
      const label = state.lang === "ar" ? item.ar : item.en;
      if (q && !item.ar.toLowerCase().includes(q) && !item.en.toLowerCase().includes(q)) continue;
      nav.appendChild(el("button", {
        type: "button",
        className: "nav-item" + (state.active === item.id ? " active" : ""),
        text: label,
        onClick: () => { state.active = item.id; renderNav(); renderSection(); }
      }));
    }
  }

  async function renderSection() {
    const root = document.getElementById("content-root");
    const sec = NAV_SECTIONS.find((s) => s.id === state.active) || NAV_SECTIONS[0];
    document.getElementById("section-title").textContent = state.lang === "ar" ? sec.ar : sec.en;
    document.getElementById("section-subtitle").textContent = t(
      "متصل مباشرةً بخدمة التراخيص المستقلة (Zero-Knowledge تجاه نسخ العملاء)",
      "Connected to isolated Licensing API (zero access to customer backups)"
    );
    root.innerHTML = "";
    root.appendChild(el("div", { className: "card muted", text: t("جارٍ التحميل...", "Loading...") }));

    try {
      const view = await buildSection(state.active);
      root.innerHTML = "";
      for (const node of Array.isArray(view) ? view : [view]) root.appendChild(node);
    } catch (err) {
      if (err.status === 401) {
        showLogin();
        return;
      }
      root.innerHTML = "";
      root.appendChild(el("div", { className: "card alert-error", text: err.message }));
    }
  }

  async function buildSection(id) {
    if (id === "overview") {
      const d = await api("/proxy/overview");
      const items = [
        [t("إجمالي العملاء", "Customers"), d.customersCount],
        [t("تراخيص نشطة", "Active Licenses"), d.activeLicenses],
        [t("تراخيص معلّقة", "Suspended"), d.suspendedLicenses],
        [t("تراخيص ملغاة", "Revoked"), d.revokedLicenses],
        [t("منتهية الصلاحية", "Expired"), d.expiredLicenses],
        [t("اشتراكات نشطة", "Active Subscriptions"), d.activeSubscriptions],
        [t("تجديدات قريبة", "Pending Renewals"), d.pendingRenewals],
        [t("طلبات استعادة معلّقة", "Pending Recoveries"), d.pendingRecoveryRequests],
        [t("طلبات نقل معلّقة", "Pending Migrations"), d.pendingMigrationRequests],
        [t("خوادم مسجّلة", "Installations"), d.registeredInstallations],
        [t("الإصدارات المتاحة", "Releases"), d.availableReleases],
        [t("تنبيهات أمنية عالية", "Security Alerts"), d.recentSecurityAlerts]
      ];
      return el("div", { className: "kpi-grid" }, items.map(([label, val]) =>
        el("div", { className: "card" }, [
          el("div", { className: "kpi-label", text: label }),
          el("div", { className: "kpi-value", text: String(val ?? 0) })
        ])
      ));
    }

    if (id === "customers") {
      const list = await api("/proxy/customers");
      const code = el("input", { placeholder: "ALMAJED", required: "true" });
      const name = el("input", { placeholder: t("اسم الشركة", "Company Name"), required: "true" });
      const contact = el("input", { placeholder: t("اسم المسؤول", "Contact Name"), required: "true" });
      const email = el("input", { type: "email", placeholder: "admin@company.com", required: "true" });
      const country = el("input", { value: "SA", maxlength: "4" });
      const dep = el("select", null, [
        el("option", { value: "SELF_HOSTED", text: "SELF_HOSTED" }),
        el("option", { value: "CLOUD", text: "CLOUD" })
      ]);
      const form = el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/customers", { method: "POST", body: JSON.stringify({ code: code.value, companyName: name.value, contactName: contact.value, contactEmail: email.value, countryCode: country.value, deploymentType: dep.value }) });
            showToast(t("تم إضافة العميل بنجاح", "Customer created"));
            renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("تسجيل شركة عميلة جديدة", "Register Customer Company") }),
        el("div", { className: "form-grid" }, [
          el("label", null, [t("الكود", "Code"), code]),
          el("label", null, [t("اسم الشركة", "Company Name"), name]),
          el("label", null, [t("الشخص المسؤول", "Contact"), contact]),
          el("label", null, [t("البريد الإلكتروني", "Email"), email]),
          el("label", null, [t("الدولة", "Country"), country]),
          el("label", null, [t("نوع الاستضافة", "Deployment"), dep])
        ]),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", text: t("إضافة عميل", "Create Customer") }))
      ]);
      const table = el("div", { className: "card" }, makeTable(
        [t("الكود", "Code"), t("الشركة", "Company"), t("البريد", "Email"), t("الاستضافة", "Deployment"), t("الحالة", "Status"), "ID"],
        list.map((c) => [c.code, c.companyName, c.contactEmail, statusBadge(c.deploymentType), statusBadge(c.status), c.id])
      ));
      return [form, table];
    }

    if (id === "licenses") {
      const [list, customers] = await Promise.all([api("/proxy/licenses"), api("/proxy/customers")]);
      const custSel = el("select", { required: "true" }, customers.map((c) => el("option", { value: c.id, text: `${c.code} — ${c.companyName}` })));
      const licType = el("select", null, ["ANNUAL","MONTHLY","PERPETUAL"].map((x) => el("option", { value: x, text: x })));
      const depType = el("select", null, ["SELF_HOSTED","CLOUD"].map((x) => el("option", { value: x, text: x })));
      const maxUsers = el("input", { type: "number", value: "25", min: "1" });
      const maxInst = el("input", { type: "number", value: "1", min: "1" });
      const grace = el("input", { type: "number", value: "7", min: "0", max: "90" });
      const form = el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/licenses", { method: "POST", body: JSON.stringify({
              customerId: custSel.value, licenseType: licType.value, deploymentType: depType.value,
              maxUsers: Number(maxUsers.value), maxInstallations: Number(maxInst.value),
              gracePeriodDays: Number(grace.value), features: ALL_FEATURES
            }) });
            showToast(t("تم إصدار الترخيص الموقّع بـ Ed25519", "Ed25519 signed license issued"));
            renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("إصدار ترخيص جديد موقّع", "Issue Signed License") }),
        el("div", { className: "form-grid" }, [
          el("label", null, [t("العميل", "Customer"), custSel]),
          el("label", null, [t("نوع الترخيص", "Type"), licType]),
          el("label", null, [t("الاستضافة", "Deployment"), depType]),
          el("label", null, [t("حد المستخدمين", "Max Users"), maxUsers]),
          el("label", null, [t("حد التثبيتات", "Max Installations"), maxInst]),
          el("label", null, [t("فترة السماح (أيام)", "Grace Days"), grace])
        ]),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", disabled: customers.length ? undefined : "true", text: t("إصدار ترخيص", "Issue License") }))
      ]);

      const table = el("div", { className: "card" }, makeTable(
        ["License ID", t("العميل", "Customer"), t("النوع", "Type"), t("الانتهاء", "Expires"), t("الحالة", "Status"), t("إجراءات", "Actions")],
        list.map((l) => [
          l.licenseId, l.customerName, statusBadge(l.licenseType),
          l.expiresAt ? l.expiresAt.slice(0, 10) : t("دائم", "PERPETUAL"),
          statusBadge(l.status),
          el("div", { className: "row-actions" }, [
            l.status !== "REVOKED" ? el("button", {
              className: "btn btn-ghost btn-sm",
              text: l.status === "SUSPENDED" ? t("تفعيل", "Resume") : t("تعليق", "Suspend"),
              onClick: async () => {
                try {
                  await api("/proxy/licenses/suspend", { method: "POST", body: JSON.stringify({ licenseId: l.licenseId, suspend: l.status !== "SUSPENDED" }) });
                  showToast(t("تم تحديث حالة الترخيص", "License updated")); renderSection();
                } catch (err) { showToast(err.message, true); }
              }
            }) : null,
            l.status !== "REVOKED" ? el("button", {
              className: "btn btn-danger btn-sm",
              text: t("إلغاء نهائي", "Revoke"),
              onClick: async () => {
                if (!confirm(t("تأكيد إلغاء الترخيص نهائياً؟", "Confirm permanent license revocation?"))) return;
                try {
                  await api("/proxy/licenses/revoke", { method: "POST", body: JSON.stringify({ licenseId: l.licenseId, reason: "Vendor Control Center revocation" }) });
                  showToast(t("تم إلغاء الترخيص", "License revoked")); renderSection();
                } catch (err) { showToast(err.message, true); }
              }
            }) : null
          ])
        ])
      ));
      return [form, table];
    }

    if (id === "subscriptions") {
      const [subs, customers] = await Promise.all([api("/proxy/subscriptions"), api("/proxy/customers")]);
      const custSel = el("select", null, customers.map((c) => el("option", { value: c.id, text: `${c.code} — ${c.companyName}` })));
      const typeSel = el("select", null, ["ANNUAL","MONTHLY","PERPETUAL"].map((x) => el("option", { value: x, text: x })));
      const paySel = el("select", null, ["PAID","PENDING","OVERDUE"].map((x) => el("option", { value: x, text: x })));
      const form = el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/subscriptions", { method: "POST", body: JSON.stringify({ customerId: custSel.value, licenseType: typeSel.value, paymentStatus: paySel.value }) });
            showToast(t("تم إنشاء الاشتراك", "Subscription created")); renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("إنشاء اشتراك", "Create Subscription") }),
        el("div", { className: "form-grid" }, [
          el("label", null, [t("العميل", "Customer"), custSel]),
          el("label", null, [t("النوع", "Type"), typeSel]),
          el("label", null, [t("حالة الدفع", "Payment Status"), paySel])
        ]),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", disabled: customers.length ? undefined : "true", text: t("حفظ الاشتراك", "Save") }))
      ]);
      const table = el("div", { className: "card" }, makeTable(
        ["ID", t("العميل", "Customer ID"), t("النوع", "Type"), t("ينتهي في", "Ends"), t("الحالة", "Status"), t("الدفع", "Payment")],
        subs.map((s) => [s.id.slice(0, 8), s.customerId.slice(0, 8), statusBadge(s.licenseType), s.endsAt ? s.endsAt.slice(0,10) : "—", statusBadge(s.status), statusBadge(s.paymentStatus)])
      ));
      return [form, table];
    }

    if (id === "activations") {
      const d = await api("/proxy/activations");
      return [
        el("div", { className: "card" }, [
          el("h3", { text: t("الخوادم والتثبيتات المسجّلة", "Registered Installations") }),
          makeTable(["Installation ID", t("التسمية", "Label"), t("الإصدار", "Version"), t("الحالة", "Status"), t("آخر ظهور", "Last Seen")],
            d.servers.map((s) => [s.installationId, s.label, s.appVersion, statusBadge(s.status), s.lastSeenAt.slice(0, 19)]))
        ]),
        el("div", { className: "card" }, [
          el("h3", { text: t("سجل التفعيلات", "Activation History") }),
          makeTable(["Activation ID", "License ID", "Installation ID", t("الحالة", "Status"), t("وقت التفعيل", "Activated")],
            d.activations.map((a) => [a.id.slice(0, 8), a.licenseId, a.installationId, statusBadge(a.status), a.activatedAt.slice(0, 19)]))
        ])
      ];
    }

    if (id === "recovery") {
      const list = await api("/proxy/recovery");
      return [
        el("div", { className: "card" }, [
          el("div", { className: "muted", text: t(
            "ضمان الخصوصية: لا يملك مدير التراخيص صلاحية فك تشفير نسخ العملاء. تتم الموافقة الثنائية للطلبات عالية الخطورة وتُصدر مرجع KMS مبهم فقط.",
            "Privacy guarantee: License Admins NEVER decrypt customer backups. High-risk recoveries enforce dual approval and return opaque KMS rewrap references only."
          ) })
        ]),
        el("div", { className: "card" }, makeTable(
          [t("رقم المتابعة", "Tracking"), "License ID", t("السيناريو", "Scenario"), t("الخطورة", "Risk"), t("ثنائية؟", "Dual"), t("الحالة", "Status"), t("إجراءات", "Actions")],
          list.map((r) => [
            r.trackingNo, r.licenseId, statusBadge(r.scenario), statusBadge(r.riskLevel),
            r.dualApprovalRequired ? (r.firstApprovedBy ? "1/2" : "0/2") : "1/1",
            statusBadge(r.status),
            r.status === "PENDING" ? el("div", { className: "row-actions" }, [
              el("button", { className: "btn btn-ok btn-sm", text: t("موافقة", "Approve"), onClick: async () => {
                try {
                  await api("/proxy/recovery/decide", { method: "POST", body: JSON.stringify({ requestId: r.id, decision: "APPROVE", note: "Approved via Vendor Center" }) });
                  showToast(t("تم تسجيل الموافقة", "Approval recorded")); renderSection();
                } catch (err) { showToast(err.message, true); }
              } }),
              el("button", { className: "btn btn-danger btn-sm", text: t("رفض", "Reject"), onClick: async () => {
                try {
                  await api("/proxy/recovery/decide", { method: "POST", body: JSON.stringify({ requestId: r.id, decision: "REJECT", note: "Rejected via Vendor Center" }) });
                  showToast(t("تم الرفض", "Rejected")); renderSection();
                } catch (err) { showToast(err.message, true); }
              } })
            ]) : (r.kmsRewrapReference || "—")
          ])
        ))
      ];
    }

    if (id === "migrations") {
      const list = await api("/proxy/migrations");
      return el("div", { className: "card" }, [
        el("p", { className: "muted", text: t("تصدير بيانات العميل مستقل دائماً عن صلاحية نقل الترخيص.", "Customer data export authorization is ALWAYS independent from license transfer authorization.") }),
        makeTable(
          [t("رقم المتابعة", "Tracking"), t("الاتجاه", "Direction"), t("تصدير البيانات", "Data Export"), t("نقل الترخيص", "License Transfer"), t("الحالة", "Status"), t("قرار", "Decision")],
          list.map((m) => [
            m.trackingNo, m.direction,
            statusBadge(m.dataExportAuthorized ? "ACTIVE" : "REVOKED"),
            statusBadge(m.licenseTransferAuthorized ? "APPROVED" : "PENDING"),
            statusBadge(m.status),
            m.status === "PENDING" || m.status === "INFO_REQUIRED" ? el("div", { className: "row-actions" }, [
              el("button", { className: "btn btn-ok btn-sm", text: t("موافقة النقل", "Approve Transfer"), onClick: async () => {
                try { await api("/proxy/migrations/decide", { method: "POST", body: JSON.stringify({ requestId: m.id, decision: "APPROVE", note: "Approved" }) }); renderSection(); }
                catch (err) { showToast(err.message, true); }
              } }),
              el("button", { className: "btn btn-ghost btn-sm", text: t("طلب معلومات", "Info Req"), onClick: async () => {
                try { await api("/proxy/migrations/decide", { method: "POST", body: JSON.stringify({ requestId: m.id, decision: "INFO_REQUIRED", note: "Need verification" }) }); renderSection(); }
                catch (err) { showToast(err.message, true); }
              } }),
              el("button", { className: "btn btn-danger btn-sm", text: t("رفض النقل", "Reject Transfer"), onClick: async () => {
                try { await api("/proxy/migrations/decide", { method: "POST", body: JSON.stringify({ requestId: m.id, decision: "REJECT", note: "Export stays allowed" }) }); renderSection(); }
                catch (err) { showToast(err.message, true); }
              } })
            ]) : "—"
          ])
        )
      ]);
    }

    if (id === "releases") {
      const list = await api("/proxy/releases");
      const ver = el("input", { placeholder: "1.2.0", required: "true" });
      const ch = el("select", null, ["STABLE","SECURITY","MAINTENANCE"].map((x) => el("option", { value: x, text: x })));
      const sha = el("input", { placeholder: "64 hex chars SHA-256", required: "true", value: "a".repeat(64) });
      const notesAr = el("textarea", { placeholder: "ملاحظات الإصدار بالعربية" });
      const form = el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/releases", { method: "POST", body: JSON.stringify({ version: ver.value, channel: ch.value, packageSha256: sha.value, releaseNotesAr: notesAr.value || "تحديث موقّع" }) });
            showToast(t("تم نشر الإصدار الموقّع بـ Ed25519", "Signed release published")); renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("نشر إصدار تحديث موقّع", "Publish Signed Release") }),
        el("div", { className: "form-grid" }, [
          el("label", null, [t("الإصدار", "Version"), ver]),
          el("label", null, [t("القناة", "Channel"), ch]),
          el("label", null, ["SHA-256 Digest", sha])
        ]),
        el("label", null, [t("ملاحظات الإصدار", "Release Notes"), notesAr]),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", text: t("توقيع ونشر", "Sign & Publish") }))
      ]);
      const table = el("div", { className: "card" }, makeTable(
        [t("الإصدار", "Version"), t("القناة", "Channel"), t("الخوارزمية", "Alg"), "Key ID", t("تاريخ النشر", "Published")],
        list.map((r) => [r.version, statusBadge(r.channel), r.signedManifest.algorithm, r.signedManifest.keyId, r.publishedAt.slice(0, 19)])
      ));
      return [form, table];
    }

    if (id === "billing" || id === "payments") {
      const [billing, customers] = await Promise.all([api("/proxy/billing"), api("/proxy/customers")]);
      if (id === "billing") {
        const custSel = el("select", null, customers.map((c) => el("option", { value: c.id, text: `${c.code} — ${c.companyName}` })));
        const amount = el("input", { type: "number", min: "1", value: "5000", required: "true" });
        const form = el("form", {
          className: "card form-stack",
          onSubmit: async (e) => {
            e.preventDefault();
            try {
              await api("/proxy/billing/invoices", { method: "POST", body: JSON.stringify({ customerId: custSel.value, amount: Number(amount.value), currency: "SAR" }) });
              showToast(t("تم إصدار الفاتورة", "Invoice issued")); renderSection();
            } catch (err) { showToast(err.message, true); }
          }
        }, [
          el("h3", { text: t("إصدار فاتورة اشتراك", "Issue Subscription Invoice") }),
          el("div", { className: "form-grid" }, [
            el("label", null, [t("العميل", "Customer"), custSel]),
            el("label", null, [t("المبلغ قبل الضريبة", "Subtotal (SAR)"), amount])
          ]),
          el("div", null, el("button", { type: "submit", className: "btn btn-primary", disabled: customers.length ? undefined : "true", text: t("إصدار فاتورة", "Create Invoice") }))
        ]);
        const table = el("div", { className: "card" }, makeTable(
          [t("رقم الفاتورة", "Invoice No"), t("المبلغ", "Subtotal"), t("الضريبة", "VAT"), t("الإجمالي", "Total"), t("الحالة", "Status"), t("الاستحقاق", "Due")],
          billing.invoices.map((i) => [i.invoiceNo, i.amount, i.vatAmount, i.totalAmount + " " + i.currency, statusBadge(i.status), i.dueDate.slice(0, 10)])
        ));
        return [form, table];
      } else {
        const invSel = el("select", null, billing.invoices.map((i) => el("option", { value: i.id, text: `${i.invoiceNo} (${i.totalAmount} ${i.currency})` })));
        const ref = el("input", { placeholder: "BANK-REF-001" });
        const form = el("form", {
          className: "card form-stack",
          onSubmit: async (e) => {
            e.preventDefault();
            try {
              await api("/proxy/billing/payments", { method: "POST", body: JSON.stringify({ invoiceId: invSel.value, referenceNo: ref.value || undefined }) });
              showToast(t("تم تسجيل الدفعة", "Payment recorded")); renderSection();
            } catch (err) { showToast(err.message, true); }
          }
        }, [
          el("h3", { text: t("تسجيل دفعة", "Record Payment") }),
          el("div", { className: "form-grid" }, [
            el("label", null, [t("الفاتورة", "Invoice"), invSel]),
            el("label", null, [t("المرجع البنكي", "Reference"), ref])
          ]),
          el("div", null, el("button", { type: "submit", className: "btn btn-primary", disabled: billing.invoices.length ? undefined : "true", text: t("تسجيل الدفعة", "Save Payment") }))
        ]);
        const table = el("div", { className: "card" }, makeTable(
          [t("المرجع", "Reference"), "Invoice ID", t("الطريقة", "Method"), t("المبلغ", "Amount"), t("التاريخ", "Paid At")],
          billing.payments.map((p) => [p.referenceNo, p.invoiceId.slice(0, 8), p.method, p.amount, p.paidAt.slice(0, 19)])
        ));
        return [form, table];
      }
    }

    if (id === "support") {
      const [list, customers] = await Promise.all([api("/proxy/support"), api("/proxy/customers")]);
      const custSel = el("select", null, customers.map((c) => el("option", { value: c.id, text: `${c.code} — ${c.companyName}` })));
      const subj = el("input", { placeholder: t("عنوان التذكرة", "Ticket Subject"), required: "true" });
      const prio = el("select", null, ["NORMAL","HIGH","URGENT","LOW"].map((x) => el("option", { value: x, text: x })));
      const form = el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/support", { method: "POST", body: JSON.stringify({ customerId: custSel.value || "GENERAL", subject: subj.value, priority: prio.value }) });
            showToast(t("تم فتح تذكرة الدعم", "Ticket opened")); renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("فتح تذكرة دعم", "Open Support Ticket") }),
        el("div", { className: "form-grid" }, [
          el("label", null, [t("العميل", "Customer"), custSel]),
          el("label", null, [t("الموضوع", "Subject"), subj]),
          el("label", null, [t("الأولوية", "Priority"), prio])
        ]),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", text: t("إنشاء تذكرة", "Create Ticket") }))
      ]);
      const table = el("div", { className: "card" }, makeTable(
        [t("الرقم", "No"), t("الفئة", "Category"), t("الموضوع", "Subject"), t("الأولوية", "Priority"), t("الحالة", "Status")],
        list.map((tk) => [tk.ticketNo, tk.category, tk.subject, statusBadge(tk.priority), statusBadge(tk.status)])
      ));
      return [form, table];
    }

    if (id === "security") {
      const list = await api("/proxy/security");
      return el("div", { className: "card" }, makeTable(
        [t("الخطورة", "Severity"), t("النوع", "Event"), t("الملخص", "Summary"), "IP", t("التاريخ", "Time")],
        list.map((e) => [statusBadge(e.severity), e.eventType, e.summary, e.ipAddress || "—", e.createdAt.slice(0, 19)])
      ));
    }

    if (id === "audit") {
      const list = await api("/proxy/audit");
      return el("div", { className: "card" }, makeTable(
        [t("الإجراء", "Action"), t("الكيان", "Entity"), "ID", t("المستخدم", "Actor"), t("التاريخ", "Time")],
        list.map((a) => [a.action, a.entity, a.entityId.slice(0, 14), a.vendorUserId ? a.vendorUserId.slice(0, 8) : "SYSTEM", a.createdAt.slice(0, 19)])
      ));
    }

    if (id === "staff") {
      const list = await api("/proxy/staff");
      const fullName = el("input", { required: "true", placeholder: "Second Admin" });
      const email = el("input", { type: "email", required: "true", placeholder: "licadmin@vendor.local" });
      const password = el("input", { type: "password", required: "true", minlength: "12" });
      const role = el("select", null, ["LICENSE_ADMIN","SECURITY_ADMIN","SUPPORT_AGENT","BILLING_ADMIN","SYSTEM_OWNER"].map((r) => el("option", { value: r, text: r })));
      const form = el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/staff", { method: "POST", body: JSON.stringify({ fullName: fullName.value, email: email.value, password: password.value, role: role.value }) });
            showToast(t("تم إضافة مستخدم المزوّد", "Vendor staff created")); renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("إضافة موظف مزوّد", "Add Vendor User") }),
        el("div", { className: "form-grid" }, [
          el("label", null, [t("الاسم", "Full Name"), fullName]),
          el("label", null, [t("البريد", "Email"), email]),
          el("label", null, [t("كلمة المرور (12+)", "Password (12+)"), password]),
          el("label", null, [t("الدور", "Role"), role])
        ]),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", text: t("إنشاء مستخدم", "Add Staff") }))
      ]);
      const table = el("div", { className: "card" }, makeTable(
        [t("الاسم", "Name"), t("البريد", "Email"), t("الدور", "Role"), "MFA", t("آخر دخول", "Last Login")],
        list.map((u) => [u.fullName, u.email, statusBadge(u.role), statusBadge(u.mfaEnabled ? "ACTIVE" : "PENDING"), u.lastLoginAt ? u.lastLoginAt.slice(0, 19) : "—"])
      ));
      return [form, table];
    }

    if (id === "roles") {
      const cfg = await api("/proxy/config");
      const rows = Object.entries(cfg.roles || {}).map(([r, perms]) => [statusBadge(r), String(perms.length), perms.join(", ")]);
      return el("div", { className: "card" }, makeTable([t("الدور", "Role"), t("العدد", "Count"), t("الصلاحيات", "Permissions")], rows));
    }

    if (id === "config") {
      const cfg = await api("/proxy/config");
      const dual = el("input", { type: "checkbox" }); dual.checked = Boolean(cfg.dualApprovalEnabled);
      const mfa = el("input", { type: "checkbox" }); mfa.checked = Boolean(cfg.mfaRequiredForHighRisk);
      const grace = el("input", { type: "number", value: String(cfg.defaultGracePeriodDays), min: "0", max: "90" });
      return el("form", {
        className: "card form-stack",
        onSubmit: async (e) => {
          e.preventDefault();
          try {
            await api("/proxy/config", { method: "PATCH", body: JSON.stringify({ dualApprovalEnabled: dual.checked, mfaRequiredForHighRisk: mfa.checked, defaultGracePeriodDays: Number(grace.value) }) });
            showToast(t("تم حفظ الإعدادات", "Configuration saved")); renderSection();
          } catch (err) { showToast(err.message, true); }
        }
      }, [
        el("h3", { text: t("سياسات المنصة الأمنية", "Platform Security Policies") }),
        el("label", { className: "checkbox-row" }, [dual, t("تفعيل الموافقة الثنائية لطلبات الاستعادة عالية الخطورة", "Require dual approval for high-risk recoveries")]),
        el("label", { className: "checkbox-row" }, [mfa, t("إلزام التحقق الثنائي MFA للإجراءات الحساسة", "Require MFA step-up for high-risk actions")]),
        el("label", null, [t("فترة السماح الافتراضية (أيام)", "Default Grace Period (days)"), grace]),
        el("pre", { className: "mono", text: JSON.stringify(cfg.backupPolicy, null, 2) }),
        el("div", null, el("button", { type: "submit", className: "btn btn-primary", text: t("حفظ التغييرات", "Save Changes") }))
      ]);
    }

    if (id === "keys") {
      const keys = await api("/api/public-keys");
      return el("div", { className: "card form-stack" }, [
        el("p", { className: "muted", text: t("المفاتيح العامة للتحقق فقط. المفاتيح الخاصة لا تغادر الخادم أبداً ولا تُعرض هنا.", "Public verification keys ONLY. Private signing keys never leave the backend.") }),
        el("h4", { text: "License Verification Key: " + keys.licenseKeyId }),
        el("pre", { className: "mono", text: keys.licensePublicKeyPem }),
        el("h4", { text: "Update Verification Key: " + keys.updateKeyId }),
        el("pre", { className: "mono", text: keys.updatePublicKeyPem })
      ]);
    }

    return el("div", { className: "card form-stack" }, [
      el("h3", { text: t("معلومات الجلسة الحالية", "Active Vendor Session") }),
      el("div", null, [t("البريد: ", "Email: "), el("strong", { text: state.user?.email || "-" })]),
      el("div", null, [t("الدور: ", "Role: "), statusBadge(state.user?.role || "-")]),
      el("div", null, [t("تحقق MFA: ", "MFA Verified: "), statusBadge(state.user?.mfaVerified ? "ACTIVE" : "PENDING")])
    ]);
  }

  function showLogin() {
    document.getElementById("login-view").classList.remove("hidden");
    document.getElementById("app-view").classList.add("hidden");
  }

  function showApp(user) {
    state.user = user;
    document.getElementById("session-email").textContent = user.email;
    document.getElementById("session-role").textContent = user.role;
    document.getElementById("login-view").classList.add("hidden");
    document.getElementById("app-view").classList.remove("hidden");
    applyLocaleAndTheme();
    renderSection();
  }

  async function init() {
    document.getElementById("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("login-error");
      errBox.classList.add("hidden");
      try {
        const res = await api("/api/login", {
          method: "POST",
          body: JSON.stringify({
            email: document.getElementById("login-email").value,
            password: document.getElementById("login-password").value,
            totpCode: document.getElementById("login-totp").value || undefined
          })
        });
        showApp(res.user);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove("hidden");
      }
    });

    const toggleLang = () => { state.lang = state.lang === "ar" ? "en" : "ar"; applyLocaleAndTheme(); if (state.user) renderSection(); };
    const toggleTheme = () => { state.theme = state.theme === "dark" ? "light" : "dark"; applyLocaleAndTheme(); };
    document.getElementById("lang-toggle").addEventListener("click", toggleLang);
    document.getElementById("login-lang-toggle").addEventListener("click", toggleLang);
    document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
    document.getElementById("login-theme-toggle").addEventListener("click", toggleTheme);
    document.getElementById("refresh-btn").addEventListener("click", renderSection);
    document.getElementById("nav-search").addEventListener("input", (e) => { state.navFilter = e.target.value; renderNav(); });
    document.getElementById("logout-btn").addEventListener("click", async () => {
      await api("/api/logout", { method: "POST" });
      state.user = null;
      showLogin();
    });

    try {
      const s = await api("/api/session");
      if (s.authenticated) showApp(s.user);
      else showLogin();
    } catch {
      showLogin();
    }
  }

  init();
})();
