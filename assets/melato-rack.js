/* Melato Rack — Fluid Atelier Physics, Interruptible Flight & Mobile-Native Gestures
 * Drop-in replacement for assets/melato-rack.js
 */
(function () {
  'use strict';
  if (window.MelatoRackAtelier) { window.MelatoRackAtelier.init(); return; }

  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');

  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hermite(t) { return t * t * (3 - 2 * t); }
  function easeOutExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function Rack(root) {
    this.root = root;
    this.viewport = root.querySelector('[data-rack-viewport]');
    this.track = root.querySelector('[data-rack-track]');
    this.items = Array.from(root.querySelectorAll('[data-rack-item]'));
    if (!this.viewport || !this.track || !this.items.length) return;

    // Cache all item DOM references once — zero per-frame querySelector overhead
    this.itemRefs = this.items.map(function (item) {
      var link = item.querySelector('[data-rack-link]');
      return {
        item: item,
        link: link,
        garment: item.querySelector('[data-rack-garment]'),
        canvas: item.querySelector('[data-rack-canvas]'),
        image: link ? link.querySelector('img') : null
      };
    });

    this.data = this.items.map(function (item) {
      try { return JSON.parse(item.querySelector('[data-rack-data]').textContent); } catch (_) { return null; }
    });

    this.abort = new AbortController();
    this.pos = 0;
    this.posV = 0;
    this.target = 0;
    this.active = -1;
    this.selected = null;
    this.hoveredIndex = -1;
    this.state = 'idle'; // 'idle' | 'opening' | 'open' | 'closing'
    this.flightId = 0;

    this.raf = 0;
    this.stageRaf = 0;
    this.turntableRaf = 0;
    this.unwindRaf = 0;
    this.revealTimer = 0;
    this.drawerTimer = 0;
    this.sliderTimer = 0;
    this.unzipTimer = 0;
    this.wheelTimer = 0;

    this.edge = 0;
    this.swing = 0;
    this.swingV = 0;
    this.lastVelocity = 0;
    this.clock = 0;
    this.visible = true;
    this.busy = false;
    this.allowRailTick = false;
    this.destroyed = false;
    this.isOpenView = false;
    this.rotation = 0;
    this.imageCache = Object.create(null);

    this.clothStates = this.items.map(function (_, i) {
      return {
        swing: 0, swingV: 0,
        drape: 0, drapeV: 0,
        twist: 0, twistV: 0,
        lift: 0, liftV: 0,
        wave: 0, phase: i * 0.62
      };
    });

    this.stageCloth = {
      swing: 0, swingV: 0,
      drape: 0, drapeV: 0,
      twist: 0, twistV: 0,
      lift: 0, liftV: 0,
      wave: 0, phase: 0,
      flare: 0
    };

    this.stage = root.querySelector('[data-rack-stage]');
    this.live = root.querySelector('[data-rack-live]');
    this.caption = root.querySelector('[data-rack-caption]');
    this.counter = root.querySelector('[data-rack-counter]');
    this.prev = root.querySelector('[data-rack-prev]');
    this.next = root.querySelector('[data-rack-next]');

    root.classList.add('mrack--js');
    this.preloadWarm();
    this.measure();
    this.snapTo(Math.min(2, this.items.length - 1), true);
    this.bind();
    this.bindStage();

    var self = this;
    this.resize = new ResizeObserver(function () {
      self.measure();
      self.syncStageCanvasDpr();
      self.snapTo(Math.max(0, self.active), true);
    });
    this.resize.observe(this.viewport);

    this.observer = new IntersectionObserver(function (entries) {
      self.visible = entries[0].isIntersecting;
      if (!self.visible) self.stop();
      else if (self.state === 'idle') self.tick();
    }, { rootMargin: '100px' });
    this.observer.observe(root);
  }

  Rack.prototype.on = function (node, event, fn, options) {
    if (node) node.addEventListener(event, fn, Object.assign({}, options, { signal: this.abort.signal }));
  };

  Rack.prototype.syncStageCanvasDpr = function () {
    if (!this.stageCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var targetW = Math.round(560 * dpr);
    var targetH = Math.round(700 * dpr);
    if (this.stageCanvas.width !== targetW || this.stageCanvas.height !== targetH) {
      this.stageCanvas.width = targetW;
      this.stageCanvas.height = targetH;
    }
  };

  Rack.prototype.getImage = function (url) {
    if (!url) return null;
    var cached = this.imageCache[url];
    if (cached) return cached;
    var self = this;
    var img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      if (self.destroyed) return;
      if (self.selected !== null) self.renderStageCloth();
      else if (!self.raf) self.render();
    };
    img.src = url;
    this.imageCache[url] = img;
    return img;
  };

  Rack.prototype.preloadWarm = function () {
    var self = this;
    this.data.forEach(function (entry, idx) {
      if (!entry) return;
      if (idx < 6 && entry.front) self.getImage(entry.front);
      if (idx < 5 && entry.angles && entry.angles.length) {
        entry.angles.forEach(function (view) {
          if (view.degrees <= 90 || view.degrees >= 270) self.getImage(view.url);
        });
      }
    });
  };

  Rack.prototype.preloadProduct = function (data) {
    if (!data) return;
    var self = this;
    if (data.front) this.getImage(data.front);
    if (data.back) this.getImage(data.back);
    if (data.angles) data.angles.forEach(function (view) { self.getImage(view.url); });
    if (data.openViews) data.openViews.forEach(function (view) { self.getImage(view.url); });
  };

  Rack.prototype.hasFullCircle = function (views) {
    return !!(views && views.length && views[views.length - 1].degrees >= 270);
  };

  Rack.prototype.resolveAngleBracket = function (views, rawDegrees) {
    if (!views || !views.length) return null;
    var fullCircle = this.hasFullCircle(views);
    var candidates = views.map(function (v) {
      return { degrees: Number(v.degrees), baseDegrees: Number(v.degrees), url: v.url };
    });
    var deg = Number(rawDegrees) || 0;
    if (fullCircle) {
      deg = ((deg % 360) + 360) % 360;
      if (candidates[0].degrees === 0) {
        candidates.push({ degrees: 360, baseDegrees: 0, url: candidates[0].url });
      }
    } else {
      deg = clamp(Math.abs(deg), candidates[0].degrees, candidates[candidates.length - 1].degrees);
    }

    var nearest = candidates.reduce(function (best, candidate) {
      return Math.abs(candidate.degrees - deg) < Math.abs(best.degrees - deg) ? candidate : best;
    }, candidates[0]);

    var lower = candidates[0], upper = candidates[candidates.length - 1];
    for (var i = 0; i < candidates.length - 1; i++) {
      if (deg >= candidates[i].degrees && deg <= candidates[i + 1].degrees) {
        lower = candidates[i];
        upper = candidates[i + 1];
        break;
      }
    }

    var span = Math.max(1, upper.degrees - lower.degrees);
    var t = clamp((deg - lower.degrees) / span, 0, 1);
    var isLowerNearest = nearest.url === lower.url;
    var secondary = isLowerNearest ? upper : lower;
    // Complementary blend weight: 0 at frame center, 0.5 at midpoint between frames
    var distToNearest = isLowerNearest ? t : (1 - t);
    var blend = nearest.url === secondary.url ? 0 : clamp(hermite(distToNearest * 2) * 0.5, 0, 0.5);
    var dir = isLowerNearest ? 1 : -1;

    return {
      nearest: nearest,
      secondary: secondary,
      blend: blend,
      dir: dir,
      residual: clamp(deg - nearest.degrees, -7.5, 7.5)
    };
  };

  Rack.prototype.clothEnergy = function (state) {
    if (!state) return 0;
    return (
      Math.abs(state.swing || 0) +
      Math.abs(state.drape || 0) +
      Math.abs(state.twist || 0) * 0.08 +
      Math.abs(state.wave || 0) +
      Math.abs(state.flare || 0) * 20
    );
  };

  Rack.prototype.drawCloth = function (canvas, container, primaryUrl, secondaryUrl, blendAlpha, state, blendDir) {
    if (!canvas || !container || typeof canvas.getContext !== 'function' || motion.matches) {
      if (container) container.classList.remove('has-cloth-mesh');
      return false;
    }

    // Energy gate: keep crisp native <img> at rest — zero wasted 2D canvas draws
    var energy = this.clothEnergy(state);
    if (energy < 0.04 && (!secondaryUrl || blendAlpha <= 0.02)) {
      container.classList.remove('has-cloth-mesh');
      return false;
    }

    var primaryImg = this.getImage(primaryUrl);
    if (!primaryImg || !primaryImg.complete || !primaryImg.naturalWidth) {
      container.classList.remove('has-cloth-mesh');
      return false;
    }

    var ctx;
    try { ctx = canvas.getContext('2d'); } catch (_) { ctx = null; }
    if (!ctx) {
      container.classList.remove('has-cloth-mesh');
      return false;
    }

    var secondaryImg = (secondaryUrl && blendAlpha > 0.02) ? this.getImage(secondaryUrl) : null;
    if (secondaryImg && (!secondaryImg.complete || !secondaryImg.naturalWidth)) secondaryImg = null;

    var cw = canvas.width || 560;
    var ch = canvas.height || 700;
    var scaleX = cw / 560;
    var scaleY = ch / 700;
    var sw = primaryImg.naturalWidth;
    var sh = primaryImg.naturalHeight;
    ctx.clearRect(0, 0, cw, ch);

    var strips = 28;
    var swing = state ? state.swing : 0;
    var drape = state ? state.drape : 0;
    var twist = state ? state.twist : 0;
    var wave = state ? state.wave : 0;
    var phase = state ? state.phase : 0;
    var flare = state && state.flare ? state.flare : 0;

    var destCoords = new Array(strips + 1);
    for (var i = 0; i <= strips; i++) {
      var t = i / strips;
      var u = t <= 0.14 ? 0 : hermite((t - 0.14) / 0.86);
      var uPow = Math.pow(u, 1.42);
      var uDrape = Math.pow(u, 2.08);
      var ripple = Math.sin(u * Math.PI * 1.95 - phase) * wave * Math.pow(u, 1.3);
      var xDisplace = (uPow * swing * 2.1 + uDrape * drape * 2.75 + ripple) * scaleX;
      var yDisplace = -Math.pow(u, 1.8) * Math.min(8, Math.abs(swing) * 0.17 + Math.abs(drape) * 0.22) * scaleY;
      var pleat = 1 - Math.min(0.055, Math.abs(twist) * 0.0011 * Math.pow(u, 1.1)) + Math.sin(u * Math.PI * 2.3 - phase) * (drape * 0.0022 * u) + flare * u;
      destCoords[i] = { x: xDisplace, y: t * ch + yDisplace, pleat: pleat };
    }

    // Complementary crossfade with subtle opposing parallax prevents double-exposure ghosting
    var secAlpha = secondaryImg ? clamp(blendAlpha, 0, 0.5) : 0;
    var priAlpha = secondaryImg ? (1 - secAlpha * 0.72) : 1;
    var parallax = (blendDir || 1) * secAlpha * 6 * scaleX;

    for (var s = 0; s < strips; s++) {
      var t0 = s / strips;
      var t1 = (s + 1) / strips;
      var c0 = destCoords[s];
      var c1 = destCoords[s + 1];

      var dw = cw * ((c0.pleat + c1.pleat) * 0.5);
      var dx = (c0.x + c1.x) * 0.5;
      var destX = (cw - dw) * 0.5 + dx;
      var destY = c0.y;
      var destH = Math.max(1, c1.y - c0.y + 1.25 * scaleY);

      var sy = t0 * sh;
      var sHeight = (t1 - t0) * sh + 0.95;

      ctx.globalAlpha = priAlpha;
      ctx.drawImage(primaryImg, 0, sy, sw, sHeight, destX - parallax * 0.4, destY, dw, destH);
      if (secondaryImg) {
        ctx.globalAlpha = secAlpha;
        ctx.drawImage(
          secondaryImg,
          0,
          t0 * secondaryImg.naturalHeight,
          secondaryImg.naturalWidth,
          (t1 - t0) * secondaryImg.naturalHeight + 0.95,
          destX + parallax * 0.6,
          destY,
          dw,
          destH
        );
      }
    }

    // Subtle fabric sheen shift during active sway
    var totalSway = swing * 0.65 + drape * 0.35;
    if (Math.abs(totalSway) > 0.65) {
      var sheenX = (cw * 0.5) + clamp(totalSway * 4.5 * scaleX, -cw * 0.35, cw * 0.35);
      var grad = ctx.createLinearGradient(sheenX - 150 * scaleX, 0, sheenX + 150 * scaleX, 0);
      var sheenAlpha = clamp(Math.abs(totalSway) * 0.01, 0.015, 0.05);
      grad.addColorStop(0, 'rgba(0,0,0,0.03)');
      grad.addColorStop(0.5, 'rgba(255,255,255,' + sheenAlpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(0,0,0,0.04)');
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalAlpha = 1;
    container.classList.add('has-cloth-mesh');
    return true;
  };

  Rack.prototype.measure = function () {
    this.vw = this.viewport.clientWidth;
    this.centers = this.items.map(function (item) { return item.offsetLeft + item.offsetWidth / 2; });
    this.maxPos = this.vw / 2 - this.centers[0];
    this.minPos = this.vw / 2 - this.centers[this.centers.length - 1];
    this.pos = clamp(this.pos, this.minPos, this.maxPos);
    this.target = clamp(this.target, this.minPos, this.maxPos);
  };

  Rack.prototype.nearest = function (pos) {
    var best = 0, distance = Infinity;
    for (var i = 0; i < this.centers.length; i++) {
      var d = Math.abs(this.centers[i] + pos - this.vw / 2);
      if (d < distance) { best = i; distance = d; }
    }
    return best;
  };

  Rack.prototype.snapTo = function (index, immediate) {
    index = clamp(index, 0, this.items.length - 1);
    this.target = this.vw / 2 - this.centers[index];
    if (immediate || motion.matches) {
      this.pos = this.target;
      this.posV = 0;
      this.swing = 0;
      this.swingV = 0;
      this.lastVelocity = 0;
      this.clothStates.forEach(function (st) {
        st.swing = 0; st.swingV = 0; st.drape = 0; st.drapeV = 0;
        st.twist = 0; st.twistV = 0; st.lift = 0; st.liftV = 0; st.wave = 0;
      });
      this.render();
    } else {
      this.tick();
    }
  };

  Rack.prototype.stop = function () {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.edge = 0;
    this.hover = null;
  };

  Rack.prototype.applyHoverParting = function (hoverIndex) {
    if (this.state !== 'idle' || this.selected !== null || motion.matches) return;
    if (this.hoveredIndex === hoverIndex) return;
    this.hoveredIndex = hoverIndex;
    this.items.forEach(function (item, i) {
      if (hoverIndex < 0) {
        item.style.translate = '0px';
      } else if (i === hoverIndex - 1) {
        item.style.translate = '-14px';
      } else if (i === hoverIndex + 1) {
        item.style.translate = '14px';
      } else {
        item.style.translate = '0px';
      }
    });
  };

  Rack.prototype.impulseNeighbors = function (centerIndex, strength) {
    for (var i = 0; i < this.clothStates.length; i++) {
      var st = this.clothStates[i];
      var dist = Math.abs(i - centerIndex);
      var falloff = Math.max(0, 1 - dist * 0.24);
      var dir = i === centerIndex ? 0.35 : (i < centerIndex ? -1 : 1);
      st.swingV += dir * strength * falloff;
      st.drapeV += dir * strength * 1.4 * falloff;
      st.twistV += dir * strength * 2.5 * falloff;
      st.liftV += Math.min(2.2, Math.abs(strength) * 0.25 * falloff);
    }
  };

  Rack.prototype.tick = function () {
    if (this.raf || this.destroyed || !this.visible || document.hidden) return;
    if (this.selected !== null && !this.allowRailTick) return;
    var self = this, last = performance.now();

    function step(now) {
      if (self.destroyed || (self.selected !== null && !self.allowRailTick)) {
        self.raf = 0;
        return;
      }
      var dt = clamp((now - last) / 16.667, 0.25, 2);
      last = now;
      self.clock += dt * 0.14;

      if (motion.matches) {
        self.pos = self.target;
        self.posV = 0;
        self.swing = 0;
        self.swingV = 0;
        self.render();
        self.raf = 0;
        return;
      }

      if (self.edge) {
        var edgeStep = self.edge * 7.2 * dt;
        self.target = clamp(self.target + edgeStep, self.minPos, self.maxPos);
        if (self.hover) self.hover.pos = clamp(self.hover.pos + edgeStep, self.minPos, self.maxPos);
      }

      // Velocity-preserving spring physics on the chrome rail
      var disp = self.target - self.pos;
      var stiffness = self.drag ? 0.26 : 0.145;
      var damping = self.drag ? 0.72 : 0.78;
      self.posV = (self.posV + disp * stiffness * dt) * Math.pow(damping, dt);
      var velocity = self.posV * dt;
      self.pos = clamp(self.pos + velocity, self.minPos - 28, self.maxPos + 28);
      if (self.pos < self.minPos || self.pos > self.maxPos) {
        self.posV *= 0.65;
      }

      var accel = velocity - self.lastVelocity;
      self.lastVelocity = velocity;

      self.swingV += (-velocity * 0.042 - accel * 0.095 - self.swing * 0.08) * dt;
      self.swingV *= Math.pow(0.83, dt);
      self.swing = clamp(self.swing + self.swingV * dt, -9.5, 9.5);

      var totalEnergy = Math.abs(self.swing) + Math.abs(self.swingV) + Math.abs(self.posV);
      var n = self.clothStates.length;
      for (var i = 0; i < n; i++) {
        var st = self.clothStates[i];
        var leftSwing = i > 0 ? self.clothStates[i - 1].swing : st.swing;
        var rightSwing = i < n - 1 ? self.clothStates[i + 1].swing : st.swing;
        var neighborForce = (leftSwing + rightSwing - 2 * st.swing) * 0.062;

        if (i > 0 && (st.swing - leftSwing) < -5.5) {
          var collision = (-5.5 - (st.swing - leftSwing)) * 0.32;
          st.swingV += collision;
          self.clothStates[i - 1].swingV -= collision * 0.85;
          st.liftV += collision * 0.24;
        }

        var dCenter = (self.centers[i] + self.pos - self.vw / 2) / Math.min(self.vw, 850);
        var centerWeight = Math.max(0.38, 1 - Math.min(Math.abs(dCenter), 1.25) * 0.42);

        st.swingV += ((-velocity * 0.045 * centerWeight) - (accel * 0.115 * centerWeight) - st.swing * 0.084 + neighborForce) * dt;
        st.swingV *= Math.pow(0.84, dt);
        st.swing = clamp(st.swing + st.swingV * dt, -11, 11);

        st.drapeV += ((st.swing - st.drape) * 0.13 - velocity * 0.03 * centerWeight - st.drape * 0.05) * dt;
        st.drapeV *= Math.pow(0.81, dt);
        st.drape = clamp(st.drape + st.drapeV * dt, -14, 14);

        st.twistV += (-velocity * 0.36 * centerWeight - st.twist * 0.105) * dt;
        st.twistV *= Math.pow(0.80, dt);
        st.twist = clamp(st.twist + st.twistV * dt, -34, 34);

        st.liftV += (-st.lift * 0.28) * dt;
        st.liftV *= Math.pow(0.78, dt);
        st.lift = clamp(st.lift + st.liftV * dt, -4, 4);

        st.phase += (0.13 + Math.min(0.32, Math.abs(velocity) * 0.014 + Math.abs(st.drapeV) * 0.045)) * dt;
        st.wave = clamp(Math.abs(st.drape) * 0.44 + Math.abs(velocity) * 0.16, 0, 6);

        totalEnergy += (Math.abs(st.swing) + Math.abs(st.swingV) + Math.abs(st.drape) + Math.abs(st.drapeV) + Math.abs(st.twist) * 0.15 + Math.abs(st.lift)) * 0.25;
      }

      self.render();
      if (Math.abs(self.target - self.pos) > 0.18 || totalEnergy > 0.06 || self.edge) {
        self.raf = requestAnimationFrame(step);
      } else {
        self.pos = clamp(self.target, self.minPos, self.maxPos);
        self.posV = 0;
        self.swing = 0;
        self.swingV = 0;
        self.lastVelocity = 0;
        self.clothStates.forEach(function (st) {
          st.swing = 0; st.swingV = 0; st.drape = 0; st.drapeV = 0;
          st.twist = 0; st.twistV = 0; st.lift = 0; st.liftV = 0; st.wave = 0;
        });
        self.render();
        self.raf = 0;
        self.announce();
      }
    }
    this.raf = requestAnimationFrame(step);
  };

  Rack.prototype.render = function () {
    this.track.style.transform = 'translate3d(' + this.pos.toFixed(2) + 'px,0,0)';
    for (var i = 0; i < this.itemRefs.length; i++) {
      var ref = this.itemRefs[i];
      var item = ref.item;
      var st = this.clothStates[i] || { swing: this.swing, drape: 0, twist: 0, lift: 0, wave: 0, phase: 0 };
      var d = (this.centers[i] + this.pos - this.vw / 2) / Math.min(this.vw, 850);
      var distance = Math.min(Math.abs(d), 1);
      var angle = motion.matches ? 0 : clamp(-d * 82 + st.twist * 0.45, -58, 58);
      var views = this.data[i] && this.data[i].angles;
      var garment = ref.garment;
      var canvas = ref.canvas;
      var image = ref.image;

      if (views && views.length) {
        var fullCircle = this.hasFullCircle(views);
        var baseSweep = clamp(d * 145 - st.twist * 0.75, -88, 88);
        var desired = fullCircle ? ((baseSweep < 0 ? 360 + baseSweep : baseSweep) % 360) : Math.min(Math.abs(baseSweep), 90);
        var bracket = this.resolveAngleBracket(views, desired);
        var view = bracket ? bracket.nearest : views[0];
        if (image && image.getAttribute('src') !== view.url) image.src = view.url;
        if (Math.abs(d) < 1.35) {
          this.drawCloth(
            canvas,
            garment,
            view.url,
            bracket && bracket.secondary ? bracket.secondary.url : null,
            bracket ? bracket.blend : 0,
            st,
            bracket ? bracket.dir : 1
          );
        } else if (garment) {
          garment.classList.remove('has-cloth-mesh');
        }
        angle = motion.matches ? 0 : clamp(-d * 12 + (bracket ? bracket.residual * 0.45 : 0), -9, 9);
      } else if (image && Math.abs(d) < 1.2) {
        this.drawCloth(canvas, garment, this.data[i] && this.data[i].front, null, 0, st, 1);
      } else if (garment) {
        garment.classList.remove('has-cloth-mesh');
      }

      var sway = motion.matches ? 0 : (st.swing * 0.72 + this.swing * 0.28) * (1 - distance * 0.35);
      var liftY = motion.matches ? 0 : (-Math.min(5.5, Math.abs(sway) * 0.28 + Math.abs(st.drape) * 0.14) + (st.lift || 0));
      item.style.transform = 'perspective(1150px) translate3d(0,' + liftY.toFixed(2) + 'px,0) rotateY(' + angle.toFixed(2) + 'deg) rotateZ(' + sway.toFixed(2) + 'deg) scale(' + (1 - distance * 0.12).toFixed(3) + ')';
      item.style.zIndex = String(100 - Math.round(distance * 80));
      // GPU-composited opacity dimming (replaces per-frame filter: brightness/contrast)
      item.style.setProperty('--mrack-depth', (1 - distance * 0.2).toFixed(3));
      item.style.setProperty('--mrack-shadow-x', clamp(-sway * 2.5 - st.drape * 1.1, -24, 24).toFixed(1) + 'px');
      item.style.setProperty('--mrack-shadow-scale', clamp(1 - Math.abs(angle) * 0.005 + Math.abs(st.drape) * 0.014, 0.72, 1.22).toFixed(3));
    }

    var active = this.nearest(this.pos);
    if (active !== this.active) {
      this.active = active;
      this.items.forEach(function (item, index) { item.classList.toggle('is-active', index === active); });
      var data = this.data[active];
      if (this.caption && data) this.caption.textContent = data.title + ' / ' + data.price;
      if (this.counter) this.counter.textContent = String(active + 1).padStart(2, '0') + ' / ' + String(this.items.length).padStart(2, '0');
      if (this.prev) this.prev.disabled = active === 0;
      if (this.next) this.next.disabled = active === this.items.length - 1;
      this.preloadProduct(data);
    }
  };

  Rack.prototype.announce = function () {
    if (this.live && this.data[this.active]) {
      this.live.textContent = this.data[this.active].title + ', ' + (this.active + 1) + ' of ' + this.items.length;
    }
  };

  Rack.prototype.bind = function () {
    var self = this, vp = this.viewport;

    this.on(vp, 'pointerenter', function (e) {
      if (e.pointerType === 'mouse' && fine.matches && !motion.matches) {
        self.hover = { x: e.clientX, pos: self.target };
      }
    });

    this.on(vp, 'pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      self.suppressClick = false;
      self.hover = null;
      self.edge = 0;
      self.applyHoverParting(-1);
      self.drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        pos: self.pos,
        last: e.clientX,
        time: performance.now(),
        velocity: 0,
        moved: false
      };
    });

    this.on(window, 'pointermove', function (e) {
      if (!self.drag || self.drag.id !== e.pointerId) return;
      var drag = self.drag, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        self.drag = null;
        return;
      }
      if (Math.abs(dx) > 7) {
        if (!drag.moved) {
          drag.moved = true;
          vp.setPointerCapture(e.pointerId);
          vp.classList.add('is-dragging');
        }
        var now = performance.now();
        var dtMs = Math.max(1, now - drag.time);
        var instV = (e.clientX - drag.last) / dtMs;
        drag.velocity = drag.velocity * 0.35 + instV * 0.65;
        drag.last = e.clientX;
        drag.time = now;
        self.target = clamp(drag.pos + dx, self.minPos, self.maxPos);
        self.tick();
      }
    });

    function release(e) {
      if (!self.drag || self.drag.id !== e.pointerId) return;
      var drag = self.drag;
      self.drag = null;
      if (vp.hasPointerCapture(e.pointerId)) vp.releasePointerCapture(e.pointerId);
      vp.classList.remove('is-dragging');
      self.suppressClick = drag.moved;
      var v = e.type === 'pointerup' && performance.now() - drag.time < 120 ? drag.velocity : 0;
      if (drag.moved) {
        // Carry true pointer release velocity directly into the rail spring
        self.posV = clamp(v * 16.667, -45, 45);
        self.snapTo(self.nearest(clamp(self.target + v * 190, self.minPos, self.maxPos)));
        if (!motion.matches && Math.abs(v) > 0.28) {
          self.impulseNeighbors(self.active, -v * 4.0);
        }
      }
    }

    this.on(window, 'pointerup', release);
    this.on(window, 'pointercancel', release);

    this.on(vp, 'pointermove', function (e) {
      if (self.drag || !self.hover || e.pointerType !== 'mouse' || motion.matches || self.selected !== null) return;
      var bounds = vp.getBoundingClientRect();
      var x = (e.clientX - bounds.left) / Math.max(1, bounds.width);
      self.target = clamp(self.hover.pos + (e.clientX - self.hover.x) * 1.45, self.minPos, self.maxPos);
      self.edge = x < 0.16 ? (0.16 - x) / 0.16 : x > 0.84 ? -(x - 0.84) / 0.16 : 0;
      self.tick();
    });

    this.on(vp, 'pointerleave', function (e) {
      self.hover = null;
      self.edge = 0;
      self.applyHoverParting(-1);
      if (self.drag) return;
      var bounds = vp.getBoundingClientRect();
      // Do not yank the rail backward if the user moved downward toward controls
      if (e && typeof e.clientY === 'number' && bounds.height && e.clientY >= bounds.bottom - 4) return;
      self.snapTo(self.nearest(self.target));
    });

    this.itemRefs.forEach(function (ref, index) {
      self.on(ref.link, 'pointerenter', function (e) {
        if (e.pointerType === 'mouse' && fine.matches && !self.drag) {
          self.applyHoverParting(index);
        }
      });
      self.on(ref.link, 'click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (self.suppressClick) { self.suppressClick = false; return; }
        self.open(index);
      });
      self.on(ref.link, 'focus', function () {
        if (self.selected === null) self.snapTo(index);
      });
    });

    this.on(vp, 'wheel', function (e) {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !e.deltaX) return;
      var multiplier = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? self.vw : 1;
      var next = clamp(self.target - e.deltaX * multiplier, self.minPos, self.maxPos);
      if (next === self.target) return;
      e.preventDefault();
      self.hover = null;
      self.edge = 0;
      self.target = next;
      self.tick();
      clearTimeout(self.wheelTimer);
      self.wheelTimer = setTimeout(function () { self.snapTo(self.nearest(self.target)); }, 140);
    }, { passive: false });

    this.on(vp, 'keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        self.hover = null;
        self.edge = 0;
        var index = e.key === 'Home' ? 0 : e.key === 'End' ? self.items.length - 1 : self.nearest(self.target) + (e.key === 'ArrowRight' ? 1 : -1);
        self.snapTo(index);
        var clamped = clamp(index, 0, self.items.length - 1);
        var activeLink = self.itemRefs[clamped] && self.itemRefs[clamped].link;
        if (activeLink && activeLink !== e.target) activeLink.focus({ preventScroll: true });
      } else if (e.key === 'Enter' && e.target === vp) {
        e.preventDefault();
        self.open(self.active);
      }
    });

    this.on(this.prev, 'click', function () { self.snapTo(self.nearest(self.target) - 1); });
    this.on(this.next, 'click', function () { self.snapTo(self.nearest(self.target) + 1); });
    this.on(document, 'visibilitychange', function () {
      if (document.hidden) self.stop();
      else if (self.state === 'idle') self.tick();
    });
    this.on(motion, 'change', function () { self.stop(); self.snapTo(self.active, true); });
  };

  Rack.prototype.setStagePhysics = function (active) {
    if (this.art) this.art.classList.toggle('is-physics', !!active);
  };

  Rack.prototype.bindStage = function () {
    var self = this, s = this.stage;
    if (!s) return;
    this.art = s.querySelector('[data-rack-art]');
    this.flip = s.querySelector('[data-rack-flip]');
    this.faceFront = s.querySelector('.mrack__face--front');
    this.imgFront = s.querySelector('[data-rack-img-front]');
    this.imgBlend = s.querySelector('[data-rack-img-blend]');
    this.stageCanvas = s.querySelector('[data-rack-stage-canvas]');
    this.stageShadow = s.querySelector('[data-rack-stage-shadow]');
    this.imgBack = s.querySelector('[data-rack-img-back]');
    this.drawer = s.querySelector('[data-rack-drawer]');
    this.sizes = s.querySelector('[data-rack-sizes]');
    this.addBtn = s.querySelector('[data-rack-add]');
    this.msg = s.querySelector('[data-rack-msg]');
    this.turn = s.querySelector('[data-rack-turn]');
    this.openBtn = s.querySelector('[data-rack-side="open"]');

    this.syncStageCanvasDpr();

    this.on(s.querySelector('[data-rack-close]'), 'click', function () { self.close(); });
    this.on(s, 'cancel', function (e) {
      e.preventDefault();
      if (self.drawer.classList.contains('is-open')) self.closeDrawer();
      else self.close();
    });
    this.on(document, 'keydown', function (e) {
      if (e.key === 'Escape' && self.state === 'opening' && !s.open) {
        e.preventDefault();
        self.close();
      }
    });
    this.on(s.querySelector('[data-rack-stage-prev]'), 'click', function () { self.change(-1); });
    this.on(s.querySelector('[data-rack-stage-next]'), 'click', function () { self.change(1); });

    // Disable CSS transition while scrubbing the range slider
    this.on(this.turn, 'input', function () {
      self.setStagePhysics(true);
      clearTimeout(self.sliderTimer);
      self.setTurn(Number(self.turn.value));
      self.sliderTimer = setTimeout(function () {
        if (!self.stageRaf && !self.turntableRaf && !self.turnDrag) self.setStagePhysics(false);
      }, 120);
    });

    s.querySelectorAll('[data-rack-side]').forEach(function (b) {
      self.on(b, 'click', function () {
        self.stopTurntable();
        self.setStagePhysics(false);
        if (b.dataset.rackSide === 'open') {
          self.setOpenMode(true);
        } else {
          self.setTurn(b.dataset.rackSide === 'back' ? 180 : b.dataset.rackSide === 'angle' ? 32 : 0);
        }
      });
    });

    this.on(s.querySelector('[data-rack-zoom]'), 'click', function (e) {
      self.art.style.setProperty('--mrack-zoom-origin', '50% 42%');
      var zoom = self.art.classList.toggle('is-zoomed');
      e.currentTarget.setAttribute('aria-pressed', String(zoom));
    });

    // Dual-axis stage gesture: horizontal = 360° turntable spin, vertical down = pull-to-return
    this.on(this.art, 'pointerdown', function (e) {
      if (e.button !== 0 || e.isPrimary === false || self.turnDrag || self.state !== 'open') return;
      self.stopTurntable();
      var now = performance.now();
      self.turnDrag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        time: now,
        lastTime: now,
        vx: 0,
        vy: 0,
        axis: null,
        rotation: self.rotation
      };
      self.art.setPointerCapture(e.pointerId);
      self.art.classList.add('is-turning');
      self.setStagePhysics(true);
    });

    this.on(this.art, 'pointermove', function (e) {
      if (!self.turnDrag || self.turnDrag.id !== e.pointerId) return;
      var drag = self.turnDrag;
      var now = performance.now();
      var dt = Math.max(1, now - drag.lastTime);
      var stepDx = e.clientX - drag.lastX;
      var stepDy = e.clientY - drag.lastY;
      drag.vx = (stepDx / dt) * 16.667;
      drag.vy = stepDy / dt;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      drag.lastTime = now;

      var deltaX = e.clientX - drag.x;
      var deltaY = e.clientY - drag.y;

      if (!drag.axis && (Math.abs(deltaX) > 8 || Math.abs(deltaY) > 8)) {
        drag.axis = (!self.art.classList.contains('is-zoomed') && deltaY > 0 && Math.abs(deltaY) > Math.abs(deltaX) * 1.25)
          ? 'y'
          : 'x';
      }

      if (drag.axis === 'y') {
        var pullY = clamp(deltaY, 0, 240);
        var progress = clamp(pullY / 180, 0, 1);
        var pullX = deltaX * 0.18;
        var pullScale = 1 - progress * 0.15;
        self.art.style.transform = 'translate3d(' + pullX.toFixed(1) + 'px,' + pullY.toFixed(1) + 'px,0) scale(' + pullScale.toFixed(3) + ')';
        self.stage.style.setProperty('--mrack-backdrop-alpha', (0.94 * (1 - progress * 0.65)).toFixed(3));
        return;
      }

      var raw = drag.rotation + deltaX * 0.68;
      var min = Number(self.turn.min), max = Number(self.turn.max);
      var views = self.current && self.current.angles;
      var nextDeg = (self.hasFullCircle(views) && max >= 360) ? (((raw % 360) + 360) % 360) : clamp(raw, min, max);
      self.stageCloth.flare = clamp(Math.abs(drag.vx) * 0.0035, 0, 0.05);
      self.impulseStageCloth(stepDx * 0.22);
      self.setTurn(nextDeg);
    });

    function endTurn(e) {
      if (!self.turnDrag || self.turnDrag.id !== e.pointerId) return;
      var drag = self.turnDrag;
      self.turnDrag = null;
      self.art.classList.remove('is-turning');
      if (self.art.hasPointerCapture(e.pointerId)) self.art.releasePointerCapture(e.pointerId);

      if (drag.axis === 'y') {
        var pullY = Math.max(0, e.clientY - drag.y);
        self.stage.style.removeProperty('--mrack-backdrop-alpha');
        if (e.type === 'pointerup' && (pullY > 88 || (pullY > 20 && performance.now() - drag.lastTime < 120 && drag.vy > 0.45))) {
          self.close();
          return;
        }
        // Spring garment cleanly back into stage position
        if (!motion.matches && self.art.animate) {
          var currentTransform = self.art.style.transform || 'none';
          self.art.style.transform = '';
          self.art.animate(
            [{ transform: currentTransform }, { transform: 'none' }],
            { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
        } else {
          self.art.style.transform = '';
        }
        if (!self.stageRaf) self.setStagePhysics(false);
        return;
      }

      var v = e.type === 'pointerup' && performance.now() - drag.lastTime < 120 ? drag.vx : 0;
      if (!motion.matches && Math.abs(v) > 0.45 && self.selected !== null) {
        self.spinTurntable(v * 0.48);
      } else {
        self.stageCloth.flare = 0;
        self.renderStageCloth();
        if (!self.stageRaf) self.setStagePhysics(false);
      }
    }

    this.on(this.art, 'pointerup', endTurn);
    this.on(this.art, 'pointercancel', endTurn);
    this.on(s.querySelector('[data-rack-avail]'), 'click', function () { self.openDrawer(); });
    this.on(s.querySelector('[data-rack-drawer-close]'), 'click', function () { self.closeDrawer(); });
    this.on(this.addBtn, 'click', function () { self.addToCart(); });
    this.on(s, 'keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (self.drawer.classList.contains('is-open')) self.closeDrawer();
        else self.close();
      }
      if (e.key === 'Tab' && self.drawer.classList.contains('is-open')) self.trapDrawer(e);
    });
  };

  Rack.prototype.stopTurntable = function () {
    cancelAnimationFrame(this.turntableRaf);
    this.turntableRaf = 0;
    this.stageCloth.flare = 0;
  };

  Rack.prototype.spinTurntable = function (velocity) {
    var self = this;
    this.stopTurntable();
    this.setStagePhysics(true);
    var last = performance.now();
    var v = velocity;

    function spin(now) {
      var dt = clamp((now - last) / 16.667, 0.25, 2);
      last = now;
      v *= Math.pow(0.925, dt);
      var views = self.current && self.current.angles;
      var min = Number(self.turn.min), max = Number(self.turn.max);
      var raw = self.rotation + v * dt;
      var nextDeg = (self.hasFullCircle(views) && max >= 360) ? (((raw % 360) + 360) % 360) : clamp(raw, min, max);
      self.stageCloth.flare = clamp(Math.abs(v) * 0.0035, 0, 0.045);
      self.impulseStageCloth(v * 0.16);
      self.setTurn(nextDeg);
      if (Math.abs(v) > 0.06 && self.selected !== null && self.state === 'open') {
        self.turntableRaf = requestAnimationFrame(spin);
      } else {
        self.stopTurntable();
        self.renderStageCloth();
        if (!self.stageRaf && !self.turnDrag) self.setStagePhysics(false);
      }
    }
    this.turntableRaf = requestAnimationFrame(spin);
  };

  Rack.prototype.impulseStageCloth = function (impulse) {
    if (motion.matches) return;
    this.stageCloth.swingV = clamp(this.stageCloth.swingV - impulse * 0.36, -8.5, 8.5);
    this.stageCloth.drapeV = clamp(this.stageCloth.drapeV - impulse * 0.68, -12.5, 12.5);
    this.tickStageCloth();
  };

  Rack.prototype.tickStageCloth = function () {
    if (this.stageRaf || this.destroyed || this.selected === null || motion.matches) return;
    this.setStagePhysics(true);
    var self = this, last = performance.now();

    function step(now) {
      if (self.destroyed || self.selected === null) {
        self.stageRaf = 0;
        self.setStagePhysics(false);
        return;
      }
      var dt = clamp((now - last) / 16.667, 0.25, 2);
      last = now;
      var st = self.stageCloth;
      st.swingV += (-st.swing * 0.09) * dt;
      st.swingV *= Math.pow(0.84, dt);
      st.swing = clamp(st.swing + st.swingV * dt, -7.5, 7.5);

      st.drapeV += ((st.swing - st.drape) * 0.13 - st.drape * 0.06) * dt;
      st.drapeV *= Math.pow(0.82, dt);
      st.drape = clamp(st.drape + st.drapeV * dt, -11, 11);

      st.phase += (0.14 + Math.abs(st.drapeV) * 0.045) * dt;
      st.wave = clamp(Math.abs(st.drape) * 0.44, 0, 5);

      self.renderStageCloth();
      if (Math.abs(st.swing) + Math.abs(st.swingV) + Math.abs(st.drape) + Math.abs(st.drapeV) > 0.04) {
        self.stageRaf = requestAnimationFrame(step);
      } else {
        st.swing = 0; st.swingV = 0; st.drape = 0; st.drapeV = 0; st.wave = 0;
        self.renderStageCloth();
        self.stageRaf = 0;
        if (!self.turntableRaf && !self.turnDrag) self.setStagePhysics(false);
      }
    }
    this.stageRaf = requestAnimationFrame(step);
  };

  Rack.prototype.renderStageCloth = function () {
    if (!this.stage || !this.current) return;
    var st = this.stageCloth;
    if (this.flip) {
      this.flip.style.setProperty('--mrack-stage-sway', (st.swing * 0.46).toFixed(2) + 'deg');
    }
    if (this.stageShadow) {
      this.stageShadow.style.setProperty('--mrack-stage-shadow-x', (-st.swing * 2.2 - st.drape * 1.15).toFixed(1) + 'px');
    }
    var primaryUrl = this.imgFront ? this.imgFront.getAttribute('src') : null;
    var secondaryUrl = (this.imgBlend && !this.imgBlend.hidden) ? this.imgBlend.getAttribute('src') : null;
    var blendAlpha = this.faceFront ? Number(this.faceFront.style.getPropertyValue('--mrack-blend') || 0) : 0;
    this.drawCloth(this.stageCanvas, this.faceFront, primaryUrl, secondaryUrl, blendAlpha, st, this.lastBlendDir || 1);
  };

  Rack.prototype.unwindRotation = function (durationMs) {
    cancelAnimationFrame(this.unwindRaf);
    this.unwindRaf = 0;
    var startDeg = this.rotation || 0;
    if (motion.matches || Math.abs(startDeg) < 1) {
      this.setTurn(0);
      return;
    }
    var views = this.current && this.current.angles;
    var fullCircle = this.hasFullCircle(views);
    var delta = fullCircle && startDeg > 180 ? (360 - startDeg) : -startDeg;
    var self = this, start = performance.now(), dur = durationMs || 180;
    this.setStagePhysics(true);

    function step(now) {
      var t = clamp((now - start) / dur, 0, 1);
      var eased = easeInOutCubic(t);
      var cur = startDeg + delta * eased;
      if (fullCircle) cur = ((cur % 360) + 360) % 360;
      self.setTurn(t >= 1 ? 0 : cur);
      if (t < 1 && !self.destroyed) {
        self.unwindRaf = requestAnimationFrame(step);
      } else {
        self.unwindRaf = 0;
      }
    }
    this.unwindRaf = requestAnimationFrame(step);
  };

  Rack.prototype.setOpenMode = function (enable) {
    var openViews = this.current && this.current.openViews;
    if (!openViews || !openViews.length) return;
    clearTimeout(this.unzipTimer);
    this.stopTurntable();
    if (!enable) {
      this.isOpenView = false;
      return;
    }
    var self = this;
    this.isOpenView = true;
    this.rotation = 0;
    this.turn.value = 0;
    this.flip.style.setProperty('--mrack-turn', '0deg');
    if (this.imgBlend) { this.imgBlend.hidden = true; this.imgBlend.removeAttribute('src'); }
    if (this.faceFront) this.faceFront.style.setProperty('--mrack-blend', '0');

    var finalView = openViews[openViews.length - 1];
    var halfView = openViews.length > 1 ? openViews[0] : null;

    if (halfView && !motion.matches) {
      this.imgFront.src = halfView.url;
      this.imgFront.alt = this.current.title + ', unzipping';
      this.impulseStageCloth(3.2);
      this.renderStageCloth();
      this.unzipTimer = setTimeout(function () {
        if (!self.isOpenView || self.destroyed || !self.current) return;
        self.imgFront.src = finalView.url;
        self.imgFront.alt = self.current.title + ', inside look';
        self.impulseStageCloth(-2.4);
        self.renderStageCloth();
      }, 170);
    } else {
      this.imgFront.src = finalView.url;
      this.imgFront.alt = this.current.title + ', inside look';
      this.impulseStageCloth(2.6);
      this.renderStageCloth();
    }

    this.stage.querySelectorAll('[data-rack-side]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.rackSide === 'open'));
    });
  };

  Rack.prototype.setTurn = function (degrees) {
    clearTimeout(this.unzipTimer);
    var prevRotation = this.rotation || 0;
    this.isOpenView = false;
    this.rotation = degrees;
    this.turn.value = degrees;
    var views = this.current && this.current.angles;

    if (views && views.length) {
      var bracket = this.resolveAngleBracket(views, degrees);
      var nearest = bracket.nearest;
      this.lastBlendDir = bracket.dir;
      if (this.imgFront.getAttribute('src') !== nearest.url) this.imgFront.src = nearest.url;
      this.imgFront.alt = this.current.title + ', ' + nearest.baseDegrees + ' degree view';
      this.flip.style.setProperty('--mrack-turn', bracket.residual + 'deg');
      if (this.imgBlend && this.faceFront) {
        if (bracket.secondary && bracket.blend > 0.03 && bracket.secondary.url !== nearest.url) {
          if (this.imgBlend.getAttribute('src') !== bracket.secondary.url) this.imgBlend.src = bracket.secondary.url;
          this.imgBlend.hidden = false;
          this.faceFront.style.setProperty('--mrack-blend', bracket.blend.toFixed(3));
        } else {
          this.imgBlend.hidden = true;
          this.faceFront.style.setProperty('--mrack-blend', '0');
        }
      }
      this.stageCloth.twist = bracket.residual * 2.2;
      if (Math.abs(degrees - prevRotation) > 0.5) {
        this.impulseStageCloth(clamp((degrees - prevRotation) * 0.14, -3.5, 3.5));
      } else {
        this.renderStageCloth();
      }
    } else {
      if (this.imgBlend) this.imgBlend.hidden = true;
      if (this.faceFront) {
        this.faceFront.style.setProperty('--mrack-blend', '0');
        this.faceFront.classList.remove('has-cloth-mesh');
      }
      if (this.current && this.current.front && this.imgFront.getAttribute('src') !== this.current.front) {
        this.imgFront.src = this.current.front;
      }
      this.flip.style.setProperty('--mrack-turn', degrees + 'deg');
    }

    var normalizedDeg = views && this.hasFullCircle(views) ? (((degrees % 360) + 360) % 360) : degrees;
    this.stage.querySelectorAll('[data-rack-side]').forEach(function (b) {
      if (b.dataset.rackSide === 'open') {
        b.setAttribute('aria-pressed', 'false');
        return;
      }
      var value = b.dataset.rackSide === 'back' ? 180 : b.dataset.rackSide === 'angle' ? 32 : 0;
      var diff = Math.abs(normalizedDeg - value);
      if (value === 0 && normalizedDeg > 345) diff = 360 - normalizedDeg;
      b.setAttribute('aria-pressed', String(diff < 12));
    });
  };

  Rack.prototype.makeSpace = function (index, returning) {
    this.root.classList.toggle('is-inspecting', !returning);
    this.hoveredIndex = -1;
    var distance = Math.min(this.items[index].offsetWidth * 0.28, 96);
    var self = this;
    this.items.forEach(function (item, i) {
      item.style.translate = returning || i === index ? '0px' : (i < index ? -distance : distance) + 'px';
      if (!motion.matches && self.clothStates[i] && i !== index) {
        var falloff = Math.max(0, 1 - Math.abs(i - index) * 0.26);
        var dir = (i < index ? -1 : 1) * (returning ? -0.85 : 1);
        self.clothStates[i].swingV += dir * 2.8 * falloff;
        self.clothStates[i].drapeV += dir * 3.8 * falloff;
        self.clothStates[i].liftV += 1.8 * falloff;
      }
    });
    // Keep rail physics running so parting neighbors actually sway in real time!
    if (!motion.matches) {
      this.allowRailTick = true;
      this.tick();
    }
  };

  // Physically-sampled 24-step single-arc WAAPI trajectory (zero mid-air velocity stalls!)
  Rack.prototype.buildFlightFrames = function (dx, dy, scale, returning, start) {
    var steps = 24;
    var frames = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var p = easeOutExpo(t);
      var x, y, s, rot;

      if (!returning) {
        // Pull-out: crisp hook-lift clearing the rail bar, then continuous weighted arc to stage
        var liftClear = -24 * Math.sin(Math.min(1, t / 0.45) * Math.PI) * (1 - t * 0.35);
        var settleDip = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 3.2 : 0;
        x = lerp(dx, 0, p);
        y = lerp(dy, 0, p) + liftClear + settleDip;
        s = lerp(scale, 1, p);
        rot = -3.2 * Math.sin(Math.min(1, t / 0.42) * Math.PI) + 1.15 * Math.sin(t * Math.PI * 2) * (1 - t);
      } else {
        // Put-back: lift slightly, arc to rail, rise above bar to clear hook, crisp seat detent
        var pBack = easeInOutCubic(t);
        var clearBar = -22 * Math.sin(Math.pow(t, 0.85) * Math.PI);
        var seatBounce = t > 0.84 ? Math.sin(((t - 0.84) / 0.16) * Math.PI) * 3.5 : 0;
        x = lerp(start.x, dx, pBack);
        y = lerp(start.y, dy, pBack) + clearBar + seatBounce;
        s = lerp(start.scale, scale, pBack);
        rot = lerp(start.angle, 0, pBack) + 2.4 * Math.sin(t * Math.PI) * (1 - t * 0.5);
      }

      frames.push({
        offset: Number(t.toFixed(4)),
        transform: 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) scale(' + s.toFixed(4) + ') rotate(' + rot.toFixed(2) + 'deg)'
      });
    }
    return frames;
  };

  Rack.prototype.travel = function (from, to, returning, flightId, start) {
    if (motion.matches || !this.art.animate || !from.width || !to.width) return Promise.resolve();
    var dx = from.left + from.width / 2 - to.left - to.width / 2;
    var scale = from.width / to.width;
    // The hanger is the pivot, 14px below the stage artwork's top edge.
    var dy = from.top - to.top + 14 * (scale - 1);
    var duration = returning ? 460 : 520;
    var frames = this.buildFlightFrames(dx, dy, scale, returning, start);

    this.stage.classList.add('is-travelling');
    clearTimeout(this.revealTimer);

    var self = this;
    // Overlap backdrop & info panel reveal at 55% of pull-out flight instead of blocking until end
    if (!returning) {
      this.revealTimer = setTimeout(function () {
        if (self.flightId === flightId && !self.destroyed) {
          self.stage.classList.remove('is-travelling');
        }
      }, Math.round(duration * 0.55));
    }

    if (this.animation) {
      try { this.animation.cancel(); } catch (_) {}
    }

    // Linear easing across dense pre-sampled physics curve = buttery GPU flight with zero stalls
    var animation = this.art.animate(frames, {
      duration: duration,
      easing: 'linear',
      fill: 'both'
    });
    this.animation = animation;

    return animation.finished.catch(function () {}).then(function () {
      if (self.animation === animation) {
        animation.cancel();
        self.animation = null;
      }
      if (!returning && self.flightId === flightId) {
        self.stage.classList.remove('is-travelling');
      }
    });
  };

  Rack.prototype.open = async function (index, switching) {
    if (this.state !== 'idle' || this.selected !== null || !this.data[index] || !this.stage) return;
    var flightId = ++this.flightId;
    this.state = 'opening';
    this.busy = true;
    this.stopTurntable();
    this.drag = null;

    var data = this.data[index];
    var sourceRef = this.itemRefs[index];
    var source = sourceRef.item;
    this.preloadProduct(data);
    this.lastFocus = switching ? sourceRef.link : document.activeElement;

    // Only wait briefly if the selected garment is noticeably off-center
    var distToCenter = Math.abs((this.vw / 2 - this.centers[index]) - this.pos);
    this.snapTo(index);
    if (!motion.matches && distToCenter > 10) {
      await new Promise(function (resolve) { setTimeout(resolve, clamp(Math.round(distToCenter * 0.45), 60, 140)); });
    }
    if (this.destroyed || this.flightId !== flightId) return;

    this.pos = this.target;
    this.posV = 0;
    this.render();

    // Part neighbors with live cloth physics, overlapping pull-out after a short 70ms lead
    this.pendingIndex = index;
    this.makeSpace(index, false);
    if (!motion.matches) {
      await new Promise(function (resolve) { setTimeout(resolve, 70); });
    }
    if (this.destroyed || this.flightId !== flightId) return;

    var from = sourceRef.link.getBoundingClientRect();
    this.pendingIndex = undefined;
    this.selected = index;
    this.current = data;

    if (data.back && data.angles && data.angles.length && !data.angles.some(function (view) { return Number(view.degrees) === 180; })) {
      data.angles = data.angles.concat([{ degrees: 180, url: data.back }]).sort(function (a, b) { return Number(a.degrees) - Number(b.degrees); });
    }

    this.stage.classList.toggle('has-baked-hanger', !!data.bakedHanger);
    this.stage.classList.toggle('has-angle-views', !!(data.angles && data.angles.length));
    this.stage.setAttribute('aria-label', data.title);
    this.imgFront.src = data.front;
    this.imgFront.alt = data.title + ', front';
    if (this.imgBlend) { this.imgBlend.hidden = true; this.imgBlend.removeAttribute('src'); }
    this.imgBack.hidden = !data.back;
    if (data.back) {
      this.imgBack.src = data.back;
      this.imgBack.alt = data.title + ', back';
    } else {
      this.imgBack.removeAttribute('src');
    }
    this.stage.querySelector('[data-rack-side="back"]').hidden = !data.back && !(data.angles && data.angles.some(function (view) { return Number(view.degrees) === 180; }));
    if (this.openBtn) {
      this.openBtn.hidden = !(data.openViews && data.openViews.length);
      this.openBtn.setAttribute('aria-pressed', 'false');
    }

    var hasAngles = !!(data.angles && data.angles.length);
    var fullCircle = this.hasFullCircle(data.angles);
    this.turn.min = hasAngles ? data.angles[0].degrees : data.back ? 0 : -35;
    this.turn.max = hasAngles ? (fullCircle ? 360 : data.angles[data.angles.length - 1].degrees) : data.back ? 180 : 35;

    this.stageCloth.swing = 0; this.stageCloth.swingV = 0;
    this.stageCloth.drape = 0; this.stageCloth.drapeV = 0;
    this.stageCloth.flare = 0;
    this.setTurn(0);
    this.art.classList.remove('is-zoomed');
    this.art.style.transform = '';
    this.stage.querySelector('[data-rack-zoom]').setAttribute('aria-pressed', 'false');
    this.stage.querySelector('[data-rack-name]').textContent = data.title;
    this.stage.querySelector('[data-rack-price]').textContent = data.price;
    this.stage.querySelector('[data-rack-pdp]').href = data.url;
    this.stage.querySelector('[data-rack-stage-count]').textContent = (index + 1) + ' / ' + this.items.length;
    this.stage.querySelector('[data-rack-stage-prev]').disabled = index === 0;
    this.stage.querySelector('[data-rack-stage-next]').disabled = index === this.items.length - 1;

    this.closeDrawer(true);
    if (!motion.matches) this.stage.classList.add('is-travelling');
    this.art.style.visibility = 'hidden';
    this.stage.hidden = false;
    this.previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    this.stage.showModal();
    this.stage.querySelector('[data-rack-close]').focus({ preventScroll: true });
    this.stage.classList.add('is-open');
    source.classList.add('is-picked');

    try {
      await Promise.race([
        this.imgFront.decode().catch(function () {}),
        new Promise(function (resolve) { setTimeout(resolve, 260); })
      ]);
    } catch (_) {}
    if (this.destroyed || this.flightId !== flightId) return;

    this.art.style.visibility = '';
    this.impulseStageCloth(3.8);
    await this.travel(from, this.art.getBoundingClientRect(), false, flightId);
    if (this.destroyed || this.flightId !== flightId) return;

    this.allowRailTick = false;
    this.stop();
    this.impulseStageCloth(-2.2);
    this.state = 'open';
    this.busy = false;
  };

  Rack.prototype.close = async function (switching) {
    if (this.state === 'closing' || this.state === 'idle') return false;
    if (this.selected === null) {
      ++this.flightId;
      if (this.pendingIndex !== undefined) this.makeSpace(this.pendingIndex, true);
      this.pendingIndex = undefined;
      this.state = 'idle';
      this.busy = false;
      return true;
    }
    var flightId = ++this.flightId;
    var wasOpening = this.state === 'opening';
    this.state = 'closing';
    this.busy = true;

    clearTimeout(this.unzipTimer);
    clearTimeout(this.revealTimer);
    this.stopTurntable();
    cancelAnimationFrame(this.stageRaf);
    this.stageRaf = 0;

    var index = this.selected;
    var sourceRef = this.itemRefs[index];
    var source = sourceRef.item;

    // Sample the artwork's current transform before removing the opening animation or drag.
    var start = { x: 0, y: 0, scale: 1, angle: 0 };
    var transform = window.getComputedStyle(this.art).transform;
    if (transform && transform !== 'none' && window.DOMMatrixReadOnly) {
      var matrix = new DOMMatrixReadOnly(transform);
      start = { x: matrix.e, y: matrix.f, scale: Math.hypot(matrix.a, matrix.b), angle: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI };
    }
    var artWasVisible = this.art.style.visibility !== 'hidden';
    var drag = this.turnDrag;
    this.turnDrag = null;
    if (drag && this.art.hasPointerCapture(drag.id)) this.art.releasePointerCapture(drag.id);
    this.art.classList.remove('is-turning');
    this.stage.style.removeProperty('--mrack-backdrop-alpha');
    if (this.animation) {
      try { this.animation.cancel(); } catch (_) {}
      this.animation = null;
    }
    this.art.style.transform = '';

    this.closeDrawer(true);
    this.art.classList.remove('is-zoomed');

    // Smoothly unwind rotation during the start of return flight instead of snapping flat
    if (!wasOpening) {
      this.unwindRotation(160);
    } else {
      this.setTurn(0);
    }

    var targetRect = sourceRef.link.getBoundingClientRect();
    var self = this;

    // Begin closing neighbor gap as the hanger approaches the rail (final 35% of flight)
    if (!motion.matches && artWasVisible) {
      setTimeout(function () {
        if (self.flightId === flightId && !self.destroyed) {
          self.makeSpace(index, true);
        }
      }, 280);
    }

    if (artWasVisible) await this.travel(targetRect, this.art.getBoundingClientRect(), true, flightId, start);
    if (this.destroyed || this.flightId !== flightId) return false;

    cancelAnimationFrame(this.unwindRaf);
    this.unwindRaf = 0;
    this.setTurn(0);

    this.stage.classList.remove('is-open', 'is-travelling');
    this.stage.close();
    this.stage.hidden = true;
    source.classList.remove('is-picked');
    this.selected = null;
    this.allowRailTick = false;
    document.documentElement.style.overflow = this.previousOverflow;

    // Immediately fire hook-seat settle physics the instant the hanger lands on the rail
    if (motion.matches || !artWasVisible) {
      this.makeSpace(index, true);
    } else if (this.clothStates[index]) {
      this.clothStates[index].swingV += 3.0;
      this.clothStates[index].drapeV -= 4.2;
      this.clothStates[index].liftV -= 2.4;
      this.impulseNeighbors(index, 2.0);
      this.tick();
    }

    this.state = 'idle';
    this.busy = false;
    if (!switching && this.lastFocus && this.lastFocus.isConnected) {
      this.lastFocus.focus({ preventScroll: true });
    }
    return true;
  };

  Rack.prototype.change = async function (direction) {
    if (this.state !== 'open' || this.selected === null) return;
    var next = this.selected + direction;
    if (next < 0 || next >= this.items.length) return;
    if (await this.close(true)) await this.open(next, true);
  };

  Rack.prototype.trapDrawer = function (e) {
    var nodes = Array.from(this.drawer.querySelectorAll('button:not(:disabled),a[href]')).filter(function (n) { return n.getClientRects().length; });
    if (!nodes.length) return;
    var first = nodes[0], last = nodes[nodes.length - 1];
    if (!nodes.includes(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  Rack.prototype.openDrawer = function () {
    var self = this, data = this.current;
    if (this.state !== 'open' || !data || !this.drawer) return;
    clearTimeout(this.drawerTimer);
    this.selectedVariant = null;
    this.msg.textContent = '';
    this.drawer.inert = false;
    this.addBtn.disabled = true;
    this.addBtn.textContent = this.addBtn.dataset.selectLabel;
    this.drawer.querySelector('[data-rack-drawer-title]').textContent = data.title;
    this.sizes.replaceChildren();

    data.variants.forEach(function (variant) {
      var li = document.createElement('li');
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = variant.title === 'Default Title' ? 'ONE SIZE' : variant.title;
      button.setAttribute('aria-pressed', 'false');
      button.disabled = !variant.available;
      if (!variant.available) button.setAttribute('aria-label', button.textContent + ', sold out');
      button.addEventListener('click', function () {
        self.selectedVariant = variant;
        self.sizes.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
        self.addBtn.disabled = self.pendingCart;
        self.addBtn.textContent = self.addBtn.dataset.addLabel;
      });
      li.appendChild(button);
      self.sizes.appendChild(li);
    });

    this.drawer.hidden = false;
    void this.drawer.offsetWidth;
    this.drawer.classList.add('is-open');
    this.stage.querySelector('[data-rack-stage-body]').inert = true;
    this.stage.querySelector('[data-rack-close]').inert = true;
    (this.sizes.querySelector('button:not(:disabled)') || this.drawer.querySelector('[data-rack-drawer-close]')).focus();
  };

  Rack.prototype.closeDrawer = function (silent) {
    if (!this.drawer) return;
    clearTimeout(this.drawerTimer);
    var wasOpen = this.drawer.classList.contains('is-open');
    this.drawer.inert = true;
    this.drawer.classList.remove('is-open');
    this.stage.querySelector('[data-rack-stage-body]').inert = false;
    this.stage.querySelector('[data-rack-close]').inert = false;

    if (silent || motion.matches || !wasOpen) {
      this.drawer.hidden = true;
    } else {
      var drawer = this.drawer;
      this.drawerTimer = setTimeout(function () { drawer.hidden = true; }, 380);
    }
    if (wasOpen && !silent) this.stage.querySelector('[data-rack-avail]').focus();
  };

  Rack.prototype.addToCart = async function () {
    if (!this.selectedVariant || this.pendingCart) return;
    this.pendingCart = true;
    this.addBtn.disabled = true;
    this.msg.textContent = this.msg.dataset.adding;
    var self = this;
    var sizes = this.sizes.firstElementChild;
    try {
      var base = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
      var response = await fetch(base + 'cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: this.selectedVariant.id, quantity: 1 })
      });
      if (!response.ok) throw new Error('cart');
      await response.json();
      document.dispatchEvent(new CustomEvent('melato:cart-updated'));
      if (this.destroyed || this.sizes.firstElementChild !== sizes) return;
      this.msg.textContent = this.msg.dataset.added + ' ';
      var link = document.createElement('a');
      link.href = base + 'cart';
      link.textContent = this.msg.dataset.bag;
      this.msg.appendChild(link);
    } catch (_) {
      if (!this.destroyed && this.sizes.firstElementChild === sizes) this.msg.textContent = this.msg.dataset.error;
    } finally {
      self.pendingCart = false;
      self.addBtn.disabled = !self.selectedVariant;
    }
  };

  Rack.prototype.destroy = function () {
    this.destroyed = true;
    this.stop();
    this.stopTurntable();
    cancelAnimationFrame(this.stageRaf);
    cancelAnimationFrame(this.unwindRaf);
    clearTimeout(this.unzipTimer);
    clearTimeout(this.revealTimer);
    clearTimeout(this.drawerTimer);
    clearTimeout(this.sliderTimer);
    clearTimeout(this.wheelTimer);
    this.abort.abort();
    this.resize.disconnect();
    this.observer.disconnect();
    if (this.animation) this.animation.cancel();
    if (this.stage && this.stage.open) {
      this.stage.close();
      document.documentElement.style.overflow = this.previousOverflow;
    }
    delete this.root.__mrack;
  };

  function init() {
    document.querySelectorAll('[data-melato-rack]').forEach(function (root) {
      if (root.__mrack) return;
      var rack = new Rack(root);
      if (rack.abort) root.__mrack = rack;
    });
  }

  window.MelatoRackAtelier = { init: init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  document.addEventListener('shopify:section:load', init);
  document.addEventListener('shopify:section:unload', function (event) {
    if (event.target.__mrack) event.target.__mrack.destroy();
    event.target.querySelectorAll('[data-melato-rack]').forEach(function (root) {
      if (root.__mrack) root.__mrack.destroy();
    });
  });
})();
