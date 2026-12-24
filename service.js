/* ============================================================
   二级功能页交互脚本
   1. 通用办理表单校验（data-validate-form）
   2. 我的借阅：学号查询、续借
   3. 研讨室预约：房间/时段选择、提交、我的预约（localStorage）
   4. 电子资源：关键词过滤
   原生 JavaScript，无第三方依赖
   ============================================================ */
(function () {
  "use strict";

  /* ---------------- 通用工具 ---------------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function fmtDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function addDays(dateStr, days) {
    var d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + days);
    return fmtDate(d);
  }
  function today() { return fmtDate(new Date()); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ============================================================
     1. 通用办理表单校验
     结构：form[data-validate-form] > .form-row > .form-group[data-field]
     成功提示：form 内 [data-success]
     ============================================================ */
  var FIELD_MSG = {
    name: "请输入您的姓名（至少 2 个字符）",
    phone: "请输入正确的 11 位手机号码",
    email: "请输入正确的邮箱地址",
    studentId: "请输入学号 / 校园卡号",
    content: "请填写具体内容（不少于 10 个字）",
    purpose: "请简要说明用途（不少于 5 个字）",
    title: "请填写文献题名",
    people: "请填写预约人数（2—8 人）",
    room: "请选择一个研讨室",
    slot: "请选择预约时段",
    date: "请选择日期"
  };

  function validateField(group) {
    var field = group.querySelector("input, select, textarea");
    if (!field) return true;
    var val = "";
    if (field.type === "radio") {
      var checked = group.querySelector("input[type=radio]:checked");
      val = checked ? checked.value : "";
    } else {
      val = (field.value || "").trim();
    }
    var name = group.getAttribute("data-field") || field.name || "";
    var msg = "";
    var required = field.hasAttribute("required") || group.hasAttribute("data-required");

    if (required && !val) {
      msg = FIELD_MSG[name] || "此项为必填项，请填写";
    } else if (val && field.type === "tel" && !/^1[3-9]\d{9}$/.test(val)) {
      msg = FIELD_MSG.phone;
    } else if (val && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      msg = FIELD_MSG.email;
    } else if (val && field.hasAttribute("data-min") && val.length < parseInt(field.getAttribute("data-min"), 10)) {
      msg = FIELD_MSG[name] || ("内容不少于 " + field.getAttribute("data-min") + " 个字符");
    } else if (val && name === "people") {
      var n = parseInt(val, 10);
      if (isNaN(n) || n < 2 || n > 8) msg = FIELD_MSG.people;
    }

    group.classList.toggle("invalid", !!msg);
    var p = group.querySelector(".error-msg");
    if (p) p.textContent = msg;
    return !msg;
  }

  document.querySelectorAll("form[data-validate-form]:not([data-custom-validate])").forEach(function (form) {
    // 日期不能早于今天（未单独设置 min 时）
    form.querySelectorAll('input[type="date"]').forEach(function (d) {
      if (!d.min) d.min = today();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true;
      form.querySelectorAll("[data-field]").forEach(function (g) {
        if (!validateField(g)) ok = false;
      });
      var success = form.querySelector("[data-success]");
      if (!ok) {
        if (success) success.classList.remove("show");
        var firstBad = form.querySelector(".form-group.invalid input, .form-group.invalid select, .form-group.invalid textarea");
        if (firstBad) firstBad.focus();
        return;
      }
      if (success) {
        success.classList.add("show");
        success.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      form.reset();
      form.querySelectorAll(".form-group.invalid").forEach(function (g) {
        g.classList.remove("invalid");
        var p = g.querySelector(".error-msg");
        if (p) p.textContent = "";
      });
      setTimeout(function () { if (success) success.classList.remove("show"); }, 6000);
    });

    // 输入时清除错误态
    form.querySelectorAll("input, select, textarea").forEach(function (el) {
      el.addEventListener("input", function () {
        var g = el.closest(".form-group");
        if (g) {
          g.classList.remove("invalid");
          var p = g.querySelector(".error-msg");
          if (p) p.textContent = "";
        }
      });
    });
  });

  /* ============================================================
     2. 我的借阅：查询 + 续借
     ============================================================ */
  var borrowForm = document.getElementById("borrowQuery");
  if (borrowForm) {
    var borrowBody = document.getElementById("borrowBody");
    var borrowEmpty = document.getElementById("borrowEmpty");
    var borrowSummary = document.getElementById("borrowSummary");

    // 演示数据（静态模拟，实际由图书馆系统接口返回）
    var BOOKS = [
      { id: "B001", title: "数据结构（C 语言版）", author: "严蔚敏、吴伟民", borrow: "2026-11-20", due: "2026-12-20", renew: 1, status: "borrow" },
      { id: "B002", title: "计算机网络（第 8 版）", author: "谢希仁", borrow: "2026-11-28", due: "2026-12-28", renew: 1, status: "borrow" },
      { id: "B003", title: "深入理解计算机系统", author: "Randal E. Bryant", borrow: "2026-11-05", due: "2026-12-05", renew: 0, status: "overdue" },
      { id: "B004", title: "人类简史：从动物到上帝", author: "尤瓦尔·赫拉利", borrow: "2026-12-01", due: "2026-12-31", renew: 1, status: "borrow" }
    ];

    function statusOf(item) {
      var t = new Date(today() + "T00:00:00");
      var due = new Date(item.due + "T00:00:00");
      var diff = Math.round((due - t) / 86400000);
      if (diff < 0) return { key: "danger", text: "已逾期 " + Math.abs(diff) + " 天" };
      if (diff <= 3) return { key: "warn", text: diff === 0 ? "今日到期" : "仅剩 " + diff + " 天" };
      return { key: "ok", text: "借阅中" };
    }

    function render(list) {
      if (!list.length) {
        borrowBody.innerHTML = "";
        borrowEmpty.style.display = "block";
        if (borrowSummary) borrowSummary.textContent = "";
        return;
      }
      borrowEmpty.style.display = "none";
      var html = "";
      list.forEach(function (b) {
        var st = statusOf(b);
        var renewDisabled = b.renew <= 0;
        html += '<tr data-id="' + b.id + '">' +
          '<td>' + escapeHtml(b.title) + '</td>' +
          '<td>' + escapeHtml(b.author) + '</td>' +
          '<td>' + b.borrow + '</td>' +
          '<td class="due-cell">' + b.due + '</td>' +
          '<td><span class="status ' + st.key + '">' + st.text + '</span></td>' +
          '<td><button type="button" class="btn btn-outline btn-sm renew-btn" ' +
            (renewDisabled ? "disabled" : "") + ' data-id="' + b.id + '">' +
            (renewDisabled ? "不可续借" : "续借（剩 " + b.renew + " 次）") +
          '</button></td>' +
        '</tr>';
      });
      borrowBody.innerHTML = html;
      if (borrowSummary) {
        var overdue = list.filter(function (b) { return statusOf(b).key === "danger"; }).length;
        borrowSummary.innerHTML = "共查询到 <b>" + list.length + "</b> 册在借图书" +
          (overdue ? '，其中 <span class="status danger">' + overdue + ' 册已逾期</span>' : "，暂无逾期图书");
      }
    }

    function query() {
      var sid = borrowForm.querySelector("[name=studentId]").value.trim();
      if (!sid) {
        alert("请输入学号或校园卡号后再查询");
        return;
      }
      // 演示：任意非空学号均返回同一组模拟数据
      render(BOOKS);
    }

    borrowForm.addEventListener("submit", function (e) {
      e.preventDefault();
      query();
    });

    // 续借（事件委托）
    borrowBody.addEventListener("click", function (e) {
      var btn = e.target.closest(".renew-btn");
      if (!btn || btn.disabled) return;
      var id = btn.getAttribute("data-id");
      var item = BOOKS.filter(function (b) { return b.id === id; })[0];
      if (!item) return;
      if (item.renew <= 0) { alert("该书已达到续借次数上限，无法再次续借。"); return; }
      item.due = addDays(item.due, 30);
      item.renew -= 1;
      item.status = "borrow";
      render(BOOKS);
      alert("续借成功！新的应还日期为 " + item.due + "。");
    });

    // 页面打开即展示演示数据，方便答辩
    render(BOOKS);
  }

  /* ============================================================
     3. 研讨室预约
     ============================================================ */
  var reserveForm = document.getElementById("reserveForm");
  if (reserveForm) {
    var roomCards = reserveForm.querySelectorAll(".room-card");
    var slots = reserveForm.querySelectorAll(".slot");
    var roomInput = document.getElementById("roomName");
    var slotInput = document.getElementById("slotName");
    var reserveList = document.getElementById("reserveList");
    var STORE_KEY = "library_meeting_reserves";

    // 日期最小值为今天
    var dateInput = reserveForm.querySelector("[name=date]");
    if (dateInput) dateInput.min = today();

    // 清除某一组的错误提示
    function clearGroupError(el) {
      var g = el.closest(".form-group");
      if (!g) return;
      g.classList.remove("invalid");
      var p = g.querySelector(".error-msg");
      if (p) p.textContent = "";
    }

    // 房间选择
    roomCards.forEach(function (card) {
      var radio = card.querySelector("input[type=radio]");
      card.addEventListener("click", function () {
        roomCards.forEach(function (c) { c.classList.remove("selected"); });
        card.classList.add("selected");
        if (radio) radio.checked = true;
        roomInput.value = radio.value;
        clearGroupError(card);
      });
    });

    // 时段选择（单选）
    slots.forEach(function (slot) {
      slot.addEventListener("click", function () {
        if (slot.classList.contains("disabled")) return;
        slots.forEach(function (s) { s.classList.remove("selected"); });
        slot.classList.add("selected");
        slotInput.value = slot.getAttribute("data-slot");
        clearGroupError(slot);
      });
    });

    // 输入 / 选择时清除错误态（预约表单为自定义校验，需单独绑定）
    reserveForm.addEventListener("input", function (e) { clearGroupError(e.target); });
    reserveForm.addEventListener("change", function (e) { clearGroupError(e.target); });

    function loadReserves() {
      try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
      catch (err) { return []; }
    }
    function saveReserves(list) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (err) {}
    }

    function renderReserves() {
      var list = loadReserves();
      if (!reserveList) return;
      if (!list.length) {
        reserveList.innerHTML = '<div class="empty-tip" style="display:block;">暂无预约记录，提交上方表单即可预约研讨室。</div>';
        return;
      }
      reserveList.innerHTML = list.map(function (r) {
        return '<div class="reserve-item">' +
          '<div class="ri-main">' +
            '<b>' + escapeHtml(r.room) + ' · ' + escapeHtml(r.slot) + '</b>' +
            '<p>预约编号：' + escapeHtml(r.no) + ' ｜ 日期：' + escapeHtml(r.date) +
            ' ｜ 人数：' + escapeHtml(r.people) + ' 人 ｜ 预约人：' + escapeHtml(r.name) + '</p>' +
            '<p>用途：' + escapeHtml(r.purpose) + '</p>' +
          '</div>' +
          '<div class="ri-actions">' +
            '<button type="button" class="btn btn-ghost btn-sm cancel-reserve" data-no="' + escapeHtml(r.no) + '">取消预约</button>' +
          '</div>' +
        '</div>';
      }).join("");
    }

    reserveForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true;
      reserveForm.querySelectorAll("[data-field]").forEach(function (g) {
        if (!validateField(g)) ok = false;
      });
      if (!ok) {
        var firstBad = reserveForm.querySelector(".form-group.invalid input, .form-group.invalid select, .form-group.invalid textarea, .form-group.invalid .room-card, .form-group.invalid .slot");
        if (firstBad && firstBad.focus) firstBad.focus();
        return;
      }

      var no = "YY" + today().replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
      var record = {
        no: no,
        room: roomInput.value,
        slot: slotInput.value,
        date: dateInput.value,
        people: reserveForm.querySelector("[name=people]").value.trim(),
        name: reserveForm.querySelector("[name=name]").value.trim(),
        phone: reserveForm.querySelector("[name=phone]").value.trim(),
        purpose: reserveForm.querySelector("[name=purpose]").value.trim(),
        createdAt: new Date().toISOString()
      };
      var list = loadReserves();
      list.unshift(record);
      saveReserves(list);
      renderReserves();
      reserveForm.reset();
      roomCards.forEach(function (c) { c.classList.remove("selected"); });
      slots.forEach(function (s) { s.classList.remove("selected"); });
      roomInput.value = "";
      slotInput.value = "";
      reserveForm.querySelectorAll(".form-group.invalid").forEach(function (g) {
        g.classList.remove("invalid");
        var p = g.querySelector(".error-msg");
        if (p) p.textContent = "";
      });
      var success = document.getElementById("reserveSuccess");
      if (success) {
        success.classList.add("show");
        success.innerHTML = "预约成功！预约编号 <b>" + no + "</b>，请在预约时段开始前 30 分钟内到馆签到，逾期未签到将自动释放。";
        success.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    // 取消预约（事件委托）
    if (reserveList) {
      reserveList.addEventListener("click", function (e) {
        var btn = e.target.closest(".cancel-reserve");
        if (!btn) return;
        var no = btn.getAttribute("data-no");
        if (!confirm("确定取消预约编号 " + no + " 吗？")) return;
        var list = loadReserves().filter(function (r) { return r.no !== no; });
        saveReserves(list);
        renderReserves();
      });
      renderReserves();
    }
  }

  /* ============================================================
     4. 电子资源：关键词过滤
     ============================================================ */
  var dbSearch = document.getElementById("dbSearch");
  if (dbSearch) {
    var dbCards = document.querySelectorAll(".db-card");
    var dbEmpty = document.getElementById("dbEmpty");
    dbSearch.addEventListener("input", function () {
      var kw = dbSearch.value.trim().toLowerCase();
      var count = 0;
      dbCards.forEach(function (card) {
        var hit = !kw || card.textContent.toLowerCase().indexOf(kw) !== -1;
        card.style.display = hit ? "" : "none";
        if (hit) count++;
      });
      if (dbEmpty) dbEmpty.style.display = count === 0 ? "block" : "none";
    });

    // 数据库访问按钮（静态演示）
    document.querySelectorAll(".db-visit").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-name") || "该数据库";
        alert("【" + name + "】为校园网授权资源。\n\n在校内请直接访问；在校外请先连接校园 VPN 或使用 CARSI 统一认证登录。\n本页面为前端演示，未接入真实数据库系统。");
      });
    });
  }
})();
