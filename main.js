/* ============================================================
   广西民族师范学院图书馆 · 交互脚本
   功能：移动端菜单 / 当前导航高亮 / 首页轮播 / 回到顶部 /
        数字滚动 / 滚动显现 / 馆藏搜索筛选 / 新闻选项卡 / 留言校验
   原生 JavaScript，无任何第三方依赖
   ============================================================ */

(function () {
  "use strict";

  /* ---------- 1. 移动端汉堡菜单 ---------- */
  var navToggle = document.getElementById("navToggle");
  var mainNav = document.getElementById("mainNav");

  if (navToggle && mainNav) {
    navToggle.addEventListener("click", function () {
      var open = mainNav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.textContent = open ? "✕" : "☰";
    });
    // 点击导航链接后自动收起菜单（移动端）
    mainNav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        mainNav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.textContent = "☰";
      });
    });
  }

  /* ---------- 2. 当前页面导航高亮（支持二级页用 body[data-active] 指定栏目） ---------- */
  var current = location.pathname.split("/").pop() || "index.html";
  var bodyActive = document.body.getAttribute("data-active");
  document.querySelectorAll(".main-nav a[data-nav]").forEach(function (link) {
    var href = link.getAttribute("href");
    var nav = link.getAttribute("data-nav");
    if (href === current || (bodyActive && nav === bodyActive)) link.classList.add("active");
  });

  /* ---------- 3. 回到顶部 ---------- */
  var backTop = document.getElementById("backTop");
  window.addEventListener("scroll", function () {
    if (!backTop) return;
    if (window.scrollY > 400) backTop.classList.add("show");
    else backTop.classList.remove("show");
  }, { passive: true });

  if (backTop) {
    backTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ---------- 4. 首页 Hero 轮播 ---------- */
  var slidesWrap = document.querySelector(".hero-slides");
  if (slidesWrap) {
    var slides = slidesWrap.querySelectorAll(".hero-slide");
    var dotsWrap = document.querySelector(".hero-dots");
    var prevBtn = document.querySelector(".hero-arrow.prev");
    var nextBtn = document.querySelector(".hero-arrow.next");
    var index = 0;
    var timer = null;

    // 动态生成指示点
    slides.forEach(function (_, i) {
      var dot = document.createElement("button");
      dot.setAttribute("aria-label", "切换到第 " + (i + 1) + " 张");
      if (i === 0) dot.classList.add("active");
      dot.addEventListener("click", function () { go(i); restart(); });
      dotsWrap.appendChild(dot);
    });
    var dots = dotsWrap.querySelectorAll("button");

    function go(i) {
      index = (i + slides.length) % slides.length;
      slidesWrap.style.transform = "translateX(-" + index * 100 + "%)";
      dots.forEach(function (d, di) { d.classList.toggle("active", di === index); });
    }
    function next() { go(index + 1); }
    function prev() { go(index - 1); }
    function start() { timer = setInterval(next, 5000); }
    function stop() { if (timer) clearInterval(timer); }
    function restart() { stop(); start(); }

    if (nextBtn) nextBtn.addEventListener("click", function () { next(); restart(); });
    if (prevBtn) prevBtn.addEventListener("click", function () { prev(); restart(); });

    // 鼠标悬停暂停
    var hero = document.querySelector(".hero");
    hero.addEventListener("mouseenter", stop);
    hero.addEventListener("mouseleave", start);
    start();
  }

  /* ---------- 5. 数字滚动统计 ---------- */
  var counters = document.querySelectorAll(".stat-item .num[data-count]");
  function runCounter(el) {
    var target = parseInt(el.getAttribute("data-count"), 10);
    var suffix = el.getAttribute("data-suffix") || "";
    var duration = 1600;
    var startTs = null;
    function step(ts) {
      if (!startTs) startTs = ts;
      var progress = Math.min((ts - startTs) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3); // 缓动
      el.innerHTML = Math.floor(eased * target).toLocaleString() + "<span>" + suffix + "</span>";
      if (progress < 1) requestAnimationFrame(step);
      else el.innerHTML = target.toLocaleString() + "<span>" + suffix + "</span>";
    }
    requestAnimationFrame(step);
  }
  if ("IntersectionObserver" in window && counters.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          runCounter(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.4 });
    counters.forEach(function (c) { io.observe(c); });
  } else {
    counters.forEach(runCounter);
  }

  /* ---------- 6. 滚动显现动画 ---------- */
  var revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealEls.length) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          rio.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealEls.forEach(function (el) { rio.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("visible"); });
  }

  /* ---------- 7. 馆藏检索：关键词 + 分类筛选 ---------- */
  var bookSearch = document.getElementById("bookSearch");
  var chips = document.querySelectorAll(".filter-chips .chip");
  var bookCards = document.querySelectorAll(".book-card");
  var emptyTip = document.getElementById("emptyTip");
  var activeCategory = "all";

  function filterBooks() {
    var kw = bookSearch ? bookSearch.value.trim().toLowerCase() : "";
    var visible = 0;
    bookCards.forEach(function (card) {
      var text = card.textContent.toLowerCase();
      var cat = card.getAttribute("data-category");
      var matchKw = !kw || text.indexOf(kw) !== -1;
      var matchCat = activeCategory === "all" || cat === activeCategory;
      var show = matchKw && matchCat;
      card.style.display = show ? "" : "none";
      if (show) visible++;
    });
    if (emptyTip) emptyTip.style.display = visible === 0 ? "block" : "none";
  }

  // 支持首页搜索框通过 URL 参数 ?kw= 跳转后自动检索
  if (bookSearch) {
    var urlKw = new URLSearchParams(window.location.search).get("kw");
    if (urlKw) bookSearch.value = urlKw;
    bookSearch.addEventListener("input", filterBooks);
    if (urlKw) filterBooks();
  }
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      chips.forEach(function (c) { c.classList.remove("active"); });
      chip.classList.add("active");
      activeCategory = chip.getAttribute("data-cat");
      filterBooks();
    });
  });

  /* ---------- 8. 新闻选项卡 ---------- */
  var tabBtns = document.querySelectorAll(".tab-btn");
  var panels = document.querySelectorAll(".tab-panel");
  tabBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = btn.getAttribute("data-tab");
      tabBtns.forEach(function (b) { b.classList.remove("active"); });
      panels.forEach(function (p) { p.classList.remove("active"); });
      btn.classList.add("active");
      var panel = document.getElementById(target);
      if (panel) panel.classList.add("active");
    });
  });

  /* ---------- 9. 留言表单校验 ---------- */
  var form = document.getElementById("messageForm");
  if (form) {
    var successBox = document.getElementById("formSuccess");
    var messages = {
      name: "请输入至少 2 个字符的姓名",
      phone: "请输入正确的 11 位手机号码",
      type: "请选择咨询类型",
      content: "留言内容不少于 10 个字"
    };
    function setError(name, hasError) {
      var group = form.querySelector('[data-field="' + name + '"]');
      if (!group) return;
      group.classList.toggle("invalid", hasError);
      var p = group.querySelector(".error-msg");
      if (p) p.textContent = hasError ? (messages[name] || "该项填写有误") : "";
    }
    function clearErrors() {
      form.querySelectorAll(".form-group.invalid").forEach(function (g) {
        g.classList.remove("invalid");
        var p = g.querySelector(".error-msg");
        if (p) p.textContent = "";
      });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = form.name.value.trim();
      var phone = form.phone.value.trim();
      var type = form.type.value;
      var content = form.content.value.trim();
      var ok = true;

      if (name.length < 2) { setError("name", true); ok = false; } else setError("name", false);
      if (!/^1[3-9]\d{9}$/.test(phone)) { setError("phone", true); ok = false; } else setError("phone", false);
      if (!type) { setError("type", true); ok = false; } else setError("type", false);
      if (content.length < 10) { setError("content", true); ok = false; } else setError("content", false);

      if (!ok) {
        successBox.classList.remove("show");
        return;
      }
      // 静态站点：仅做前端演示，不真正提交到服务器
      successBox.classList.add("show");
      form.reset();
      clearErrors();
      setTimeout(function () { successBox.classList.remove("show"); }, 5000);
    });

    // 输入时清除错误状态
    form.querySelectorAll("input, select, textarea").forEach(function (el) {
      el.addEventListener("input", function () {
        var group = el.closest(".form-group");
        if (group) group.classList.remove("invalid");
      });
    });
  }

  /* ---------- 10. 页脚年份自动更新 ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
