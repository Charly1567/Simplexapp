/**
 * grapher.js
 * Módulo de graficación 2D utilizando HTML5 Canvas.
 * Diseñado especialmente para problemas con 2 variables de decisión (x1, x2).
 * Dibuja de forma premium los ejes, la región factible, las restricciones y el punto óptimo.
 */

class SimplexGrapher {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.padding = 60; // Espacio para etiquetas y números en los ejes
  }

  /**
   * Dibuja el problema de programación lineal en 2D.
   * @param {string} goal - 'max' o 'min'
   * @param {number[]} c - Coeficientes del objetivo [c1, c2]
   * @param {Object[]} constraints - Restricciones del tipo { coefficients: [a1, a2], relation, rhs }
   * @param {Object} solution - Solución devuelta por el SimplexSolver
   */
  draw(goal, c, constraints, solution) {
    if (!this.canvas) return;
    const ctx = this.ctx;
    const width = this.canvas.width;
    const height = this.canvas.height;

    // Limpiar canvas
    ctx.clearRect(0, 0, width, height);

    // Filtrar solo restricciones con coeficientes para x1 o x2 válidos
    const validConstraints = constraints.filter(con => {
      return con.coefficients.length >= 2 && 
             (Math.abs(con.coefficients[0]) > 1e-9 || Math.abs(con.coefficients[1]) > 1e-9);
    });

    // 1. Calcular intersecciones para determinar los límites del gráfico (Escala)
    const points = this.calculateAllIntersectionPoints(validConstraints);
    
    // Incluir origen
    points.push({ x: 0, y: 0 });

    // Filtrar puntos que estén en el primer cuadrante (no negatividad) y cumplan aproximadamente las restricciones
    const feasiblePoints = points.filter(p => {
      if (p.x < -1e-5 || p.y < -1e-5) return false;
      return this.isFeasiblePoint(p, validConstraints);
    });

    // Encontrar el valor máximo para ajustar la escala del gráfico
    let maxX = 5;
    let maxY = 5;

    // Considerar también los cortes con los ejes de las restricciones para asegurar que se vean completos
    validConstraints.forEach(con => {
      const a = con.coefficients[0];
      const b = con.coefficients[1];
      const rhs = con.rhs;
      if (Math.abs(a) > 1e-9) {
        const xCut = rhs / a;
        if (xCut > 0 && xCut < Infinity) points.push({ x: xCut, y: 0 });
      }
      if (Math.abs(b) > 1e-9) {
        const yCut = rhs / b;
        if (yCut > 0 && yCut < Infinity) points.push({ x: 0, y: yCut });
      }
    });

    // Usar los puntos factibles y de corte para definir los límites
    const limitPoints = points.filter(p => p.x >= 0 && p.y >= 0 && p.x < 1000000 && p.y < 1000000);
    if (limitPoints.length > 1) {
      maxX = Math.max(...limitPoints.map(p => p.x)) * 1.25; // 25% de margen
      maxY = Math.max(...limitPoints.map(p => p.y)) * 1.25;
    }

    // Evitar escalas de 0
    if (maxX < 1e-5) maxX = 5;
    if (maxY < 1e-5) maxY = 5;

    // Asegurar una proporción uniforme
    const maxVal = Math.max(maxX, maxY);
    maxX = maxVal;
    maxY = maxVal;

    // Funciones de transformación de coordenadas (Mundo -> Pantalla)
    const toScreenX = (x) => {
      return this.padding + (x / maxX) * (width - 2 * this.padding);
    };

    const toScreenY = (y) => {
      // En Canvas el eje Y va hacia abajo, en matemáticas hacia arriba
      return height - this.padding - (y / maxY) * (height - 2 * this.padding);
    };

    // --- DIBUJO ---

    // 1. Dibujar Cuadrícula de Fondo (Modo oscuro / claro)
    const isLightTheme = document.body.classList.contains('light-theme');
    ctx.strokeStyle = isLightTheme ? 'rgba(0,0,0,0.03)' : 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    const gridTicks = 10;
    for (let i = 0; i <= gridTicks; i++) {
      const val = (maxVal / gridTicks) * i;
      
      // Verticales
      ctx.beginPath();
      ctx.moveTo(toScreenX(val), toScreenY(0));
      ctx.lineTo(toScreenX(val), toScreenY(maxVal));
      ctx.stroke();

      // Horizontales
      ctx.beginPath();
      ctx.moveTo(toScreenX(0), toScreenY(val));
      ctx.lineTo(toScreenX(maxVal), toScreenY(val));
      ctx.stroke();
    }

    // 2. Dibujar Región Factible (Polígono Relleno)
    if (feasiblePoints.length >= 3) {
      // Ordenar los puntos de la región factible en sentido horario para formar un polígono convexo limpio
      const sortedFeasible = this.sortPolygonPoints(feasiblePoints);

      ctx.beginPath();
      ctx.moveTo(toScreenX(sortedFeasible[0].x), toScreenY(sortedFeasible[0].y));
      for (let i = 1; i < sortedFeasible.length; i++) {
        ctx.lineTo(toScreenX(sortedFeasible[i].x), toScreenY(sortedFeasible[i].y));
      }
      ctx.closePath();

      // Relleno semi-transparente esmeralda
      ctx.fillStyle = isLightTheme ? 'rgba(16, 185, 129, 0.15)' : 'rgba(16, 185, 129, 0.18)';
      ctx.fill();

      // Borde de la región factible
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]); // Línea discontinua
      ctx.stroke();
      ctx.setLineDash([]); // Restaurar
    }

    // 3. Dibujar Líneas de Restricción
    validConstraints.forEach((con, index) => {
      const a = con.coefficients[0];
      const b = con.coefficients[1];
      const rhs = con.rhs;

      let p1, p2;

      // Calcular puntos extremos para cruzar la pantalla completa de dibujo
      if (Math.abs(b) < 1e-9) {
        // Línea vertical x1 = rhs/a
        const xVal = rhs / a;
        p1 = { x: xVal, y: 0 };
        p2 = { x: xVal, y: maxY };
      } else if (Math.abs(a) < 1e-9) {
        // Línea horizontal x2 = rhs/b
        const yVal = rhs / b;
        p1 = { x: 0, y: yVal };
        p2 = { x: maxX, y: yVal };
      } else {
        // Línea general: y = (rhs - a*x)/b
        p1 = { x: 0, y: rhs / b };
        p2 = { x: maxX, y: (rhs - a * maxX) / b };
      }

      // Dibujar la línea de restricción
      ctx.beginPath();
      ctx.moveTo(toScreenX(p1.x), toScreenY(p1.y));
      ctx.lineTo(toScreenX(p2.x), toScreenY(p2.y));
      
      // Colores de restricciones variados
      const colors = ['#6366f1', '#ec4899', '#3b82f6', '#14b8a6', '#f43f5e'];
      ctx.strokeStyle = colors[index % colors.length];
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Añadir etiqueta "R[index+1]" al lado de la línea
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = 'bold 11px Outfit';
      // Colocar la etiqueta cerca del centro de la línea visible en el primer cuadrante
      const midX = (Math.max(0, p1.x) + Math.min(maxX, p2.x)) / 2;
      const midY = (Math.abs(b) < 1e-9) ? maxY * 0.75 : (rhs - a * midX) / b;
      
      if (midX >= 0 && midX <= maxX && midY >= 0 && midY <= maxY) {
        ctx.fillText(`R${index + 1}`, toScreenX(midX) + 8, toScreenY(midY) - 8);
      }
    });

    // 4. Dibujar Ejes de Coordenadas
    ctx.strokeStyle = isLightTheme ? '#1f2937' : '#ffffff';
    ctx.lineWidth = 2;
    
    // Eje X (x1)
    ctx.beginPath();
    ctx.moveTo(toScreenX(0), toScreenY(0));
    ctx.lineTo(toScreenX(maxVal), toScreenY(0));
    ctx.stroke();

    // Eje Y (x2)
    ctx.beginPath();
    ctx.moveTo(toScreenX(0), toScreenY(0));
    ctx.lineTo(toScreenX(0), toScreenY(maxVal));
    ctx.stroke();

    // Flechas en los extremos de los ejes
    ctx.fillStyle = ctx.strokeStyle;
    // Flecha X
    ctx.beginPath();
    ctx.moveTo(toScreenX(maxVal), toScreenY(0));
    ctx.lineTo(toScreenX(maxVal) - 10, toScreenY(0) - 5);
    ctx.lineTo(toScreenX(maxVal) - 10, toScreenY(0) + 5);
    ctx.fill();

    // Flecha Y
    ctx.beginPath();
    ctx.moveTo(toScreenX(0), toScreenY(maxVal));
    ctx.lineTo(toScreenX(0) - 5, toScreenY(maxVal) + 10);
    ctx.lineTo(toScreenX(0) + 5, toScreenY(maxVal) + 10);
    ctx.fill();

    // 5. Dibujar etiquetas de números y nombres en los ejes
    ctx.fillStyle = isLightTheme ? '#4b5563' : '#9ca3af';
    ctx.font = '500 12px Outfit';
    ctx.textAlign = 'center';
    
    // Números eje X
    const step = maxVal / 5;
    for (let i = 1; i <= 5; i++) {
      const val = step * i;
      const fmtVal = Math.round(val * 100) / 100;
      ctx.fillText(fmtVal, toScreenX(val), toScreenY(0) + 20);
    }
    
    // Números eje Y
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 1; i <= 5; i++) {
      const val = step * i;
      const fmtVal = Math.round(val * 100) / 100;
      ctx.fillText(fmtVal, toScreenX(0) - 12, toScreenY(val));
    }

    // Nombre de los Ejes
    ctx.fillStyle = isLightTheme ? '#1f2937' : '#ffffff';
    ctx.font = 'bold 14px Outfit';
    
    // Eje X1
    ctx.textAlign = 'right';
    ctx.fillText('x₁', toScreenX(maxVal), toScreenY(0) - 12);

    // Eje X2
    ctx.textAlign = 'center';
    ctx.fillText('x₂', toScreenX(0), toScreenY(maxVal) - 16);

    // 6. Dibujar la línea de nivel de la función objetivo óptima (Línea Isoganancia / Isocosto)
    if (solution.status === 'optimal' && solution.optimalValue !== null && 
        (Math.abs(c[0]) > 1e-9 || Math.abs(c[1]) > 1e-9)) {
      
      const optX1 = solution.variables[0].value;
      const optX2 = solution.variables[1].value;
      const optZ = solution.optimalValue;

      // c1 * x1 + c2 * x2 = optZ
      // Queremos dibujar esta línea pasando por (optX1, optX2)
      let pObj1, pObj2;
      const c1 = c[0];
      const c2 = c[1];

      if (Math.abs(c2) < 1e-9) {
        // Vertical
        const xVal = optZ / c1;
        pObj1 = { x: xVal, y: 0 };
        pObj2 = { x: xVal, y: maxY };
      } else if (Math.abs(c1) < 1e-9) {
        // Horizontal
        const yVal = optZ / c2;
        pObj1 = { x: 0, y: yVal };
        pObj2 = { x: maxX, y: yVal };
      } else {
        // Línea general: y = (Z - c1*x)/c2
        pObj1 = { x: 0, y: optZ / c2 };
        pObj2 = { x: maxX, y: (optZ - c1 * maxX) / c2 };
      }

      ctx.beginPath();
      ctx.moveTo(toScreenX(pObj1.x), toScreenY(pObj1.y));
      ctx.lineTo(toScreenX(pObj2.x), toScreenY(pObj2.y));
      
      ctx.strokeStyle = '#f59e0b'; // Color Oro
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 3]); // Línea punteada elegante
      ctx.stroke();
      ctx.setLineDash([]); // Restaurar

      // Dibujar punto óptimo destacado
      const sX = toScreenX(optX1);
      const sY = toScreenY(optX2);

      // Resplandor del punto óptimo
      const gradient = ctx.createRadialGradient(sX, sY, 2, sX, sY, 15);
      gradient.addColorStop(0, 'rgba(245, 158, 11, 1)');
      gradient.addColorStop(0.3, 'rgba(245, 158, 11, 0.4)');
      gradient.addColorStop(1, 'rgba(245, 158, 11, 0)');
      
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(sX, sY, 15, 0, Math.PI * 2);
      ctx.fill();

      // Círculo central
      ctx.beginPath();
      ctx.arc(sX, sY, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();

      // Tarjeta con coordenadas del óptimo
      ctx.fillStyle = isLightTheme ? 'rgba(31, 41, 55, 0.95)' : 'rgba(15, 23, 42, 0.95)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1;
      
      const labelText = `Óptimo: (${optX1}, ${optX2}) Z = ${optZ}`;
      ctx.font = 'bold 11px Outfit';
      const textWidth = ctx.measureText(labelText).width;
      
      const boxW = textWidth + 16;
      const boxH = 24;
      const boxX = Math.min(width - boxW - 10, Math.max(10, sX - boxW / 2));
      const boxY = Math.max(10, sY - 25 - boxH);

      // Dibujar rectángulo de etiqueta
      this.roundRect(ctx, boxX, boxY, boxW, boxH, 6, true, true);

      // Escribir texto
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, boxX + boxW / 2, boxY + boxH / 2);
    }
  }

  /**
   * Calcula todas las intersecciones posibles entre restricciones y los ejes coordenados.
   */
  calculateAllIntersectionPoints(constraints) {
    const points = [];
    const num = constraints.length;

    // 1. Intersecciones de pares de rectas de restricciones
    for (let i = 0; i < num; i++) {
      for (let j = i + 1; j < num; j++) {
        const con1 = constraints[i];
        const con2 = constraints[j];

        const a1 = con1.coefficients[0];
        const b1 = con1.coefficients[1];
        const c1 = con1.rhs;

        const a2 = con2.coefficients[0];
        const b2 = con2.coefficients[1];
        const c2 = con2.rhs;

        // Resolver sistema 2x2 usando Regla de Cramer
        const det = a1 * b2 - a2 * b1;
        if (Math.abs(det) > 1e-9) {
          const x = (c1 * b2 - c2 * b1) / det;
          const y = (a1 * c2 - a2 * c1) / det;
          points.push({ x, y });
        }
      }
    }

    // 2. Intersecciones de restricciones con los ejes coordenados (x1 = 0 o x2 = 0)
    constraints.forEach(con => {
      const a = con.coefficients[0];
      const b = con.coefficients[1];
      const rhs = con.rhs;

      if (Math.abs(a) > 1e-9) {
        points.push({ x: rhs / a, y: 0 });
      }
      if (Math.abs(b) > 1e-9) {
        points.push({ x: 0, y: rhs / b });
      }
    });

    return points;
  }

  /**
   * Verifica si un punto cumple con todas las restricciones del problema.
   */
  isFeasiblePoint(point, constraints) {
    const EPS = 1e-5;
    for (let i = 0; i < constraints.length; i++) {
      const con = constraints[i];
      const val = con.coefficients[0] * point.x + con.coefficients[1] * point.y;
      
      if (con.relation === '<=') {
        if (val > con.rhs + EPS) return false;
      } else if (con.relation === '>=') {
        if (val < con.rhs - EPS) return false;
      } else if (con.relation === '=') {
        if (Math.abs(val - con.rhs) > EPS) return false;
      }
    }
    return true;
  }

  /**
   * Ordena un conjunto de puntos convexos en sentido horario/antihorario.
   * Utiliza el método de ordenamiento por ángulo polar respecto al centroide de los puntos.
   */
  sortPolygonPoints(points) {
    if (points.length <= 1) return points;

    // 1. Eliminar duplicados cercanos
    const uniquePoints = [];
    const EPS = 1e-5;

    points.forEach(p => {
      let isDup = false;
      for (let i = 0; i < uniquePoints.length; i++) {
        const up = uniquePoints[i];
        if (Math.abs(up.x - p.x) < EPS && Math.abs(up.y - p.y) < EPS) {
          isDup = true;
          break;
        }
      }
      if (!isDup) uniquePoints.push(p);
    });

    if (uniquePoints.length <= 2) return uniquePoints;

    // 2. Calcular centroide aritmético
    let cx = 0;
    let cy = 0;
    uniquePoints.forEach(p => {
      cx += p.x;
      cy += p.y;
    });
    cx /= uniquePoints.length;
    cy /= uniquePoints.length;

    // 3. Ordenar por ángulo polar respecto al centroide
    return uniquePoints.sort((a, b) => {
      const angleA = Math.atan2(a.y - cy, a.x - cx);
      const angleB = Math.atan2(b.y - cy, b.x - cx);
      return angleA - angleB;
    });
  }

  /**
   * Función utilitaria para dibujar rectángulos con esquinas redondeadas en Canvas.
   */
  roundRect(ctx, x, y, width, height, radius, fill, stroke) {
    if (typeof radius === 'undefined') {
      radius = 5;
    }
    if (typeof radius === 'number') {
      radius = {tl: radius, tr: radius, br: radius, bl: radius};
    } else {
      var defaultRadius = {tl: 0, tr: 0, br: 0, bl: 0};
      for (var side in defaultRadius) {
        radius[side] = radius[side] || defaultRadius[side];
      }
    }
    ctx.beginPath();
    ctx.moveTo(x + radius.tl, y);
    ctx.lineTo(x + width - radius.tr, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius.tr);
    ctx.lineTo(x + width, y + height - radius.br);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius.br, y + height);
    ctx.lineTo(x + radius.bl, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius.bl);
    ctx.lineTo(x, y + radius.tl);
    ctx.quadraticCurveTo(x, y, x + radius.tl, y);
    ctx.closePath();
    if (fill) {
      ctx.fill();
    }
    if (stroke) {
      ctx.stroke();
    }
  }
}

// Hacer disponible globalmente
window.SimplexGrapher = SimplexGrapher;
