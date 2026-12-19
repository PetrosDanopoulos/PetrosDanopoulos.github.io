/* Eurozone Data pages: the star drawing of the app's Home screen.

   21 gold stars rise from a gold line, each on a thin stem. Dragging down
   on the blue top pulls the stars to the line; with a mouse, dragging up
   pushes them out at the top. On release they spring back.

   The drawing is decorative and hidden from screen readers. This script
   loads nothing, stores nothing and sends nothing. */
(function () {
  'use strict';

  var hero = document.querySelector('.hero');
  if (!hero || !window.requestAnimationFrame || !document.createElementNS) return;

  // The drawing of the app, on its 390 pt wide canvas.
  var STAR_TOPS = [
    182, 277, 86, 234, 113, 286, 147, 68, 322, 230, 115,
    271, 332, 136, 251, 67, 305, 113, 157, 231, 89
  ];
  var STAR_POINTS = [
    [0, 0], [2.5, 6.6], [9.5, 6.9], [4, 11.3], [5.9, 18.1],
    [0, 14.2], [-5.9, 18.1], [-4, 11.3], [-9.5, 6.9], [-2.5, 6.6]
  ];
  var STAR_HEIGHT = 18.1;
  var REST_ABOVE_LINE = 1.5;
  var CANVAS_WIDTH = 390;
  var FIRST_STAR_X = 20;
  var STAR_STEP = 17.5;
  var HIGHEST_TOP = 67;
  var LOWEST_TOP = 332;
  // The title stands between the star above it (top 147) and the one below (top 230).
  var TITLE_ABOVE = 147;
  var TITLE_BELOW = 230;

  // How the drawing sits in the blue top.
  var MAX_WIDTH = 760;      // on wide screens the stars stay together
  var LINE_MARGIN = 12;     // left and right of the gold line
  var LINE_FROM_BOTTOM = 18;
  var SHORTEST_STEM = 30;
  var DEFAULT_TOP = 58;     // the highest star, below the button at the top left

  // The timings of the app.
  var RISE_DELAY = 300;
  var RISE_DURATION = 1600;
  var FULL_DRAG_SHARE = 0.5;                 // of the height of the blue top
  var SPRING_OMEGA = 2 * Math.PI / 0.45;     // response 0.45 s
  var SPRING_DAMPING = 0.7;

  var SVG = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'stars');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  var stems = document.createElementNS(SVG, 'path');
  stems.setAttribute('fill', 'none');
  stems.setAttribute('stroke', 'rgba(255,255,255,0.55)');
  stems.setAttribute('stroke-width', '0.75');
  var line = document.createElementNS(SVG, 'line');
  line.setAttribute('stroke', '#FFCC00');
  line.setAttribute('stroke-width', '2.5');
  line.setAttribute('stroke-linecap', 'round');
  var stars = document.createElementNS(SVG, 'path');
  stars.setAttribute('fill', '#FFCC00');
  svg.appendChild(stems);
  svg.appendChild(line);
  svg.appendChild(stars);
  hero.insertBefore(svg, hero.firstChild);
  hero.classList.add('has-stars');

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var width = 0;
  var height = 0;
  var lineY = 0;
  var places = [];          // { x, top } of each star at the end of the rise
  var progress = reduceMotion ? 1 : 0;   // the rise: 0 on the line, 1 in place
  var drag = 0;             // 0 to 1 pulled down, 0 to -1 pushed up
  var velocity = 0;
  var dragging = false;
  var frame = 0;
  var riseStart = null;
  var lastTime = null;

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  function round(value) {
    return Math.round(value * 100) / 100;
  }

  /* The curve of the rise: cubic-bezier(0.22, 0.8, 0.3, 1). */
  function riseCurve(x) {
    var x1 = 0.22, y1 = 0.8, x2 = 0.3, y2 = 1;
    function bezier(t, a, b) {
      var u = 1 - t;
      return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
    }
    var low = 0, high = 1, t = x;
    for (var i = 0; i < 24; i++) {
      t = (low + high) / 2;
      if (bezier(t, x1, x2) < x) low = t; else high = t;
    }
    return bezier(t, y1, y2);
  }

  function layout() {
    width = hero.clientWidth;
    height = hero.clientHeight;
    if (!width || !height) return;
    lineY = height - LINE_FROM_BOTTOM;
    var top = parseFloat(hero.getAttribute('data-stars-top')) || DEFAULT_TOP;
    var scaleY = (lineY - SHORTEST_STEM - STAR_HEIGHT - top) / (LOWEST_TOP - HIGHEST_TOP);
    var column = Math.min(width, MAX_WIDTH);
    var left = (width - column) / 2;
    var scaleX = column / CANVAS_WIDTH;
    function y(canvasTop) { return top + (canvasTop - HIGHEST_TOP) * scaleY; }
    places = STAR_TOPS.map(function (canvasTop, index) {
      return { x: left + (FIRST_STAR_X + STAR_STEP * index) * scaleX, top: y(canvasTop) };
    });
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    line.setAttribute('x1', LINE_MARGIN);
    line.setAttribute('x2', width - LINE_MARGIN);
    line.setAttribute('y1', lineY);
    line.setAttribute('y2', lineY);
    var titleY = (y(TITLE_ABOVE) + STAR_HEIGHT + y(TITLE_BELOW)) / 2;
    hero.style.setProperty('--title-y', round(titleY) + 'px');
    draw();
  }

  function draw() {
    if (!places.length) return;
    var pushed = drag < 0 && progress >= 1 ? -drag : 0;
    var p = progress * (1 - Math.max(0, drag));
    var restTop = lineY - REST_ABOVE_LINE - STAR_HEIGHT;
    var starPath = '';
    var stemPath = '';
    for (var i = 0; i < places.length; i++) {
      var place = places[i];
      var top = restTop + (place.top - restTop) * p;
      var stemTop = lineY + (place.top + STAR_HEIGHT - lineY) * p;
      if (pushed > 0) {
        // Up along the same path, until the star has just left the blue top.
        var move = pushed * (place.top + STAR_HEIGHT);
        top = place.top - move;
        stemTop = place.top + STAR_HEIGHT - move;
      }
      for (var j = 0; j < STAR_POINTS.length; j++) {
        starPath += (j ? 'L' : 'M') + round(place.x + STAR_POINTS[j][0]) + ' ' +
          round(top + STAR_POINTS[j][1]);
      }
      starPath += 'Z';
      stemPath += 'M' + round(place.x) + ' ' + round(stemTop) + 'V' + round(lineY);
    }
    stars.setAttribute('d', starPath);
    stems.setAttribute('d', stemPath);
  }

  function tick(now) {
    frame = 0;
    var busy = false;
    if (progress < 1) {
      if (riseStart === null) riseStart = now;
      var t = (now - riseStart - RISE_DELAY) / RISE_DURATION;
      progress = t <= 0 ? 0 : t >= 1 ? 1 : riseCurve(t);
      busy = progress < 1;
    }
    if (!dragging && (drag !== 0 || velocity !== 0)) {
      var dt = lastTime === null ? 1 / 60 : Math.min(0.05, (now - lastTime) / 1000);
      var acceleration = -SPRING_OMEGA * SPRING_OMEGA * drag -
        2 * SPRING_DAMPING * SPRING_OMEGA * velocity;
      velocity += acceleration * dt;
      drag += velocity * dt;
      if (Math.abs(drag) < 0.0005 && Math.abs(velocity) < 0.005) {
        drag = 0;
        velocity = 0;
      } else {
        busy = true;
      }
    }
    lastTime = busy ? now : null;
    draw();
    if (busy) schedule();
  }

  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(tick);
  }

  function setDrag(distance, allowPush) {
    var full = FULL_DRAG_SHARE * height;
    drag = clamp(distance / full, allowPush ? -1 : 0, 1);
    velocity = 0;
    draw();
  }

  function release() {
    if (!dragging) return;
    dragging = false;
    hero.classList.remove('is-dragging');
    lastTime = null;
    schedule();
  }

  function onLink(target) {
    return target && target.closest && target.closest('a, button');
  }

  layout();
  if (window.ResizeObserver) {
    new ResizeObserver(layout).observe(hero);
  } else {
    window.addEventListener('resize', layout);
  }
  schedule();

  // Reduce Motion: the final drawing at once, and no movement.
  if (reduceMotion) return;

  hero.classList.add('can-drag');

  // Mouse and pen: down pulls, up pushes.
  var pointerStart = 0;
  hero.addEventListener('pointerdown', function (event) {
    if (event.pointerType === 'touch' || event.button !== 0 || onLink(event.target)) return;
    dragging = true;
    pointerStart = event.clientY;
    hero.classList.add('is-dragging');
    try { hero.setPointerCapture(event.pointerId); } catch (error) { /* the drag still works inside the blue top */ }
    event.preventDefault();
  });
  hero.addEventListener('pointermove', function (event) {
    if (!dragging || event.pointerType === 'touch') return;
    setDrag(event.clientY - pointerStart, true);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (name) {
    hero.addEventListener(name, function (event) {
      if (event.pointerType !== 'touch') release();
    });
  });

  // Touch: a downward drag at the top of the page pulls the stars; any
  // other drag scrolls the page as usual and the stars stay.
  var touchStartX = 0;
  var touchStartY = 0;
  var touchMode = null;
  hero.addEventListener('touchstart', function (event) {
    touchMode = null;
    if (event.touches.length !== 1 || onLink(event.target)) {
      touchMode = 'page';
      return;
    }
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  }, { passive: true });
  hero.addEventListener('touchmove', function (event) {
    if (touchMode === 'page' || event.touches.length !== 1) return;
    var dx = event.touches[0].clientX - touchStartX;
    var dy = event.touches[0].clientY - touchStartY;
    if (touchMode === null) {
      var atTop = (window.pageYOffset || document.documentElement.scrollTop || 0) <= 0;
      touchMode = dy > 0 && dy >= Math.abs(dx) && atTop && event.cancelable ? 'stars' : 'page';
      if (touchMode === 'stars') {
        dragging = true;
        hero.classList.add('is-dragging');
      }
    }
    if (touchMode === 'stars') {
      if (event.cancelable) event.preventDefault();
      setDrag(dy, false);
    }
  }, { passive: false });
  ['touchend', 'touchcancel'].forEach(function (name) {
    hero.addEventListener(name, function () {
      touchMode = null;
      release();
    });
  });
})();
