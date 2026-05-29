/**
 * app.js
 * Controlador de la Interfaz de Usuario (UI) de Simplex GO!.
 * Conecta los formularios dinámicos con el motor matemático y el módulo gráfico.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Instancias globales
  const solver = new SimplexSolver();
  let grapher = new SimplexGrapher('graph-canvas');

  // Estados de la aplicación
  let state = {
    numVars: 2,
    numConstraints: 2,
    currentStep: 0,
    solution: null,
    objectiveCoeffs: [],
    constraintsData: []
  };

  // --- Elementos de la UI ---
  const btnThemeToggle = document.getElementById('btn-theme-toggle');
  const iconSun = document.getElementById('icon-sun');
  const iconMoon = document.getElementById('icon-moon');

  const viewSetup = document.getElementById('view-setup');
  const viewEditor = document.getElementById('view-editor');
  const viewResults = document.getElementById('view-results');

  const inputNumVars = document.getElementById('num-vars');
  const inputNumConstraints = document.getElementById('num-constraints');

  const btnNextSetup = document.getElementById('btn-next-setup');
  const btnBackToSetup = document.getElementById('btn-back-to-setup');
  const btnBackToEditor = document.getElementById('btn-back-to-editor');

  const objectiveContainer = document.getElementById('objective-container');
  const constraintsContainer = document.getElementById('constraints-container');
  const simplexForm = document.getElementById('simplex-form');

  const btnTabGraph = document.getElementById('btn-tab-graph');

  // Navegación de paso a paso
  const btnPrevStep = document.getElementById('btn-prev-step');
  const btnNextStep = document.getElementById('btn-next-step');
  const stepIndicator = document.getElementById('step-indicator');
  const stepExplanationText = document.getElementById('step-explanation-text');
  const tableauTable = document.getElementById('simplex-tableau');

  // --- CONTROL DE TEMA (OSCURO/CLARO) ---
  btnThemeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-theme');
    const isLight = document.body.classList.contains('light-theme');
    
    if (isLight) {
      iconSun.classList.remove('hidden');
      iconMoon.classList.add('hidden');
    } else {
      iconSun.classList.add('hidden');
      iconMoon.classList.remove('hidden');
    }

    // Si hay un gráfico activo, volver a dibujarlo para actualizar colores de fondo/cuadrícula
    if (state.solution && state.numVars === 2) {
      drawGraph();
    }
  });

  // --- ESCUCHADORES DE DIMENSIONES ---
  inputNumVars.addEventListener('change', (e) => {
    state.numVars = parseInt(e.target.value);
  });

  inputNumConstraints.addEventListener('change', (e) => {
    state.numConstraints = parseInt(e.target.value);
  });

  // --- NAVEGACIÓN ENTRE VISTAS ---

  // De Configuración a Editor de Coeficientes
  btnNextSetup.addEventListener('click', () => {
    generateDynamicForms();
    switchView(viewSetup, viewEditor);
  });

  // Volver a Configuración desde Editor
  btnBackToSetup.addEventListener('click', () => {
    switchView(viewEditor, viewSetup);
  });

  // Volver a Editor desde Resultados
  btnBackToEditor.addEventListener('click', () => {
    switchView(viewResults, viewEditor);
  });

  function switchView(fromView, toView) {
    fromView.classList.add('hidden');
    fromView.style.opacity = 0;
    
    toView.classList.remove('hidden');
    // Forzar reflow para animación CSS
    toView.offsetHeight;
    toView.style.opacity = 1;
    toView.classList.add('fade-in');
  }

  // --- GENERACIÓN DINÁMICA DE FORMULARIOS ---
  function generateDynamicForms() {
    const vars = state.numVars;
    const cons = state.numConstraints;

    // 1. Generar Función Objetivo (Z)
    objectiveContainer.innerHTML = '';
    
    // Contenedor para coeficientes de la función objetivo
    const objInputs = [];
    for (let j = 1; j <= vars; j++) {
      const field = document.createElement('div');
      field.className = 'coefficient-input-group';
      field.innerHTML = `
        <input type="number" step="any" id="obj-x${j}" inputmode="decimal" placeholder="0" required>
        <span class="var-label">x<sub>${j}</sub></span>
      `;
      objectiveContainer.appendChild(field);
      
      if (j < vars) {
        const plus = document.createElement('span');
        plus.className = 'equation-sign';
        plus.innerHTML = '+';
        objectiveContainer.appendChild(plus);
      }
    }

    // 2. Generar Restricciones
    constraintsContainer.innerHTML = '';
    for (let i = 1; i <= cons; i++) {
      const row = document.createElement('div');
      row.className = 'constraint-row fade-in';

      // Inputs de coeficientes para cada variable en esta restricción
      let inputsHtml = '<div class="constraint-inputs">';
      for (let j = 1; j <= vars; j++) {
        inputsHtml += `
          <div class="coefficient-input-group">
            <input type="number" step="any" id="con-${i}-x${j}" inputmode="decimal" placeholder="0" required>
            <span class="var-label">x<sub>${j}</sub></span>
          </div>
        `;
        if (j < vars) {
          inputsHtml += '<span class="equation-sign">+</span>';
        }
      }
      inputsHtml += '</div>';

      // Selector de Relación (<=, >=, =) y RHS
      const rhsHtml = `
        <div class="constraint-rhs-group">
          <select id="con-${i}-relation" class="select-styled">
            <option value="<=">&le;</option>
            <option value=">=">&ge;</option>
            <option value="=">=</option>
          </select>
          <div class="coefficient-input-group" style="width: 85px;">
            <input type="number" step="any" id="con-${i}-rhs" inputmode="decimal" placeholder="0" required>
          </div>
        </div>
      `;

      row.innerHTML = inputsHtml + rhsHtml;
      constraintsContainer.appendChild(row);
    }
  }

  // --- ENVIAR FORMULARIO Y RESOLVER ---
  simplexForm.addEventListener('submit', (e) => {
    e.preventDefault();

    // 1. Recopilar datos de la Función Objetivo
    const goal = document.querySelector('input[name="opt-goal"]:checked').value;
    const c = [];
    for (let j = 1; j <= state.numVars; j++) {
      const val = parseFloat(document.getElementById(`obj-x${j}`).value) || 0;
      c.push(val);
    }

    // 2. Recopilar datos de Restricciones
    const constraints = [];
    for (let i = 1; i <= state.numConstraints; i++) {
      const coefficients = [];
      for (let j = 1; j <= state.numVars; j++) {
        const val = parseFloat(document.getElementById(`con-${i}-x${j}`).value) || 0;
        coefficients.push(val);
      }
      const relation = document.getElementById(`con-${i}-relation`).value;
      const rhs = parseFloat(document.getElementById(`con-${i}-rhs`).value) || 0;
      
      constraints.push({ coefficients, relation, rhs });
    }

    // Guardamos en el estado para graficar
    state.objectiveCoeffs = c;
    state.constraintsData = constraints;

    // 3. Resolver
    try {
      const solution = solver.solve(goal, c, constraints);
      state.solution = solution;
      state.currentStep = 0;

      // 4. Mostrar Resultados
      renderResults();
      switchView(viewEditor, viewResults);
    } catch (err) {
      console.error(err);
      alert('Ocurrió un error inesperado al resolver el problema. Verifica los datos introducidos.');
    }
  });

  // --- RENDERIZADO DE RESULTADOS ---
  function renderResults() {
    const sol = state.solution;

    // Ajustar el subtítulo
    const goalText = sol.goal === 'max' ? 'Maximización' : 'Minimización';
    document.getElementById('results-subtitle').innerText = `${goalText} con ${state.numVars} variables y ${state.numConstraints} restricciones`;

    // 1. Configurar estado y tarjetas de resumen
    const statusContainer = document.getElementById('solution-status-container');
    const statusText = document.getElementById('solution-status-text');
    const optimalZValue = document.getElementById('optimal-z-value');
    
    // Limpiar clases previas
    statusContainer.className = 'status-badge';

    if (sol.status === 'optimal') {
      statusContainer.classList.add('alert-success');
      statusText.innerHTML = '<strong>¡Solución Óptima Encontrada!</strong>';
      optimalZValue.innerText = sol.optimalValue.toFixed(4).replace(/\.?0+$/, ''); // Eliminar ceros sobrantes
    } else if (sol.status === 'unbounded') {
      statusContainer.classList.add('alert-warning');
      statusText.innerHTML = '<strong>¡Problema No Acotado!</strong> El área de soluciones factibles no tiene límites en la dirección óptima.';
      optimalZValue.innerText = '∞';
    } else { // infeasible
      statusContainer.classList.add('alert-danger');
      statusText.innerHTML = '<strong>¡Sin Solución Factible!</strong> No existe ningún punto que cumpla todas las restricciones simultáneamente.';
      optimalZValue.innerText = 'N/A';
    }

    // Rellenar cuadrícula de variables de decisión
    const varsGrid = document.getElementById('variables-summary-grid');
    varsGrid.innerHTML = '';
    
    sol.variables.forEach(v => {
      const card = document.createElement('div');
      card.className = `var-card ${v.isBasic ? 'basic' : ''}`;
      
      const roundedVal = sol.status === 'optimal' ? v.value : 'N/A';
      const statusLabel = v.isBasic ? 'Variable Básica (En la base)' : 'Variable No Básica (Cero)';

      card.innerHTML = `
        <span class="var-card-name">${v.name}</span>
        <span class="var-card-val">${roundedVal}</span>
        <span class="var-card-type">${statusLabel}</span>
      `;
      varsGrid.appendChild(card);
    });

    // Rellenar cuadrícula de holguras/excesos
    const slacksGrid = document.getElementById('slack-summary-grid');
    slacksGrid.innerHTML = '';

    if (sol.slacks.length === 0) {
      slacksGrid.innerHTML = '<p class="text-muted" style="grid-column: 1/-1; text-align: center; font-size: 13px;">No se requirieron variables de holgura o exceso.</p>';
    } else {
      sol.slacks.forEach(s => {
        const card = document.createElement('div');
        card.className = `var-card ${s.isBasic ? 'basic' : ''}`;
        
        const roundedVal = sol.status === 'optimal' ? s.value : 'N/A';
        const typeLabel = s.name.startsWith('s') ? 'Holgura (Recurso no usado)' : 'Exceso (Sobre el mínimo)';
        const statusLabel = s.isBasic ? 'Básica' : 'No Básica (0)';

        card.innerHTML = `
          <span class="var-card-name">${s.name}</span>
          <span class="var-card-val">${roundedVal}</span>
          <span class="var-card-type">${typeLabel} • ${statusLabel}</span>
        `;
        slacksGrid.appendChild(card);
      });
    }

    // 2. Habilitar o Deshabilitar pestaña de Gráfico 2D
    if (state.numVars === 2 && sol.status !== 'infeasible') {
      btnTabGraph.classList.remove('hidden');
    } else {
      btnTabGraph.classList.add('hidden');
    }

    // 3. Renderizar Tablero Paso a Paso (Paso 0)
    renderTableauStep();

    // 4. Renderizar Análisis de Sensibilidad
    renderSensitivityTab();

    // Regresar siempre al primer tab (Resumen)
    switchTab('tab-summary');
  }

  // --- RENDERIZADO DEL TABLERO SIMPLEX PASO A PASO ---
  function renderTableauStep() {
    const sol = state.solution;
    const steps = sol.iterations;
    const currentIdx = state.currentStep;
    const step = steps[currentIdx];

    // Actualizar indicador
    stepIndicator.innerText = `Paso ${currentIdx} de ${steps.length - 1}`;
    
    // Habilitar/Deshabilitar botones de navegación
    btnPrevStep.disabled = currentIdx === 0;
    btnNextStep.disabled = currentIdx === steps.length - 1;

    // Actualizar texto explicativo
    stepExplanationText.innerHTML = step.description;

    // Renderizar la tabla
    tableauTable.innerHTML = '';

    // Cabecera (Thead)
    const thead = document.createElement('thead');
    let headerRow = '<tr><th>Base</th>';
    step.colHeaders.forEach(col => {
      // Reemplazar subíndices de variables para mejor legibilidad estética
      const styledCol = col.replace(/(\d+)/g, '<sub>$1</sub>');
      headerRow += `<th>${styledCol}</th>`;
    });
    headerRow += '</tr>';
    thead.innerHTML = headerRow;
    tableauTable.appendChild(thead);

    // Cuerpo (Tbody)
    const tbody = document.createElement('tbody');
    const numRows = step.tableau.length;
    const numCols = step.tableau[0].length;

    for (let i = 0; i < numRows; i++) {
      const tr = document.createElement('tr');
      
      // Si esta fila es la fila pivote elegida para la siguiente iteración
      if (step.pivotRow === i) {
        tr.className = 'leaving';
      }

      // Columna de variable básica en la fila
      const rowName = step.rowHeaders[i].replace(/(\d+)/g, '<sub>$1</sub>');
      let rowHtml = `<td><strong>${rowName}</strong></td>`;

      // Celdas de valores de la fila
      for (let j = 0; j < numCols; j++) {
        const val = step.tableau[i][j];
        const formattedVal = Math.round(val * 1000) / 1000; // Redondear a 3 decimales
        
        let cellClass = '';
        if (step.pivotCol === j && step.pivotRow === i) {
          cellClass = 'pivot-cell';
        } else if (step.pivotCol === j) {
          cellClass = 'entering';
        }

        rowHtml += `<td class="${cellClass}">${formattedVal}</td>`;
      }

      tr.innerHTML = rowHtml;
      tbody.appendChild(tr);
    }
    
    tableauTable.appendChild(tbody);
  }

  // Eventos de Navegación del Paso a Paso
  btnPrevStep.addEventListener('click', () => {
    if (state.currentStep > 0) {
      state.currentStep--;
      renderTableauStep();
    }
  });

  btnNextStep.addEventListener('click', () => {
    if (state.currentStep < state.solution.iterations.length - 1) {
      state.currentStep++;
      renderTableauStep();
    }
  });

  // --- RENDERIZADO DEL ANÁLISIS DE SENSIBILIDAD ---
  function renderSensitivityTab() {
    const sol = state.solution;
    const tbodyConstraints = document.getElementById('sensitivity-constraints-tbody');
    const tbodyVariables = document.getElementById('sensitivity-variables-tbody');

    tbodyConstraints.innerHTML = '';
    tbodyVariables.innerHTML = '';

    if (sol.status !== 'optimal' || !sol.sensitivity) {
      tbodyConstraints.innerHTML = '<tr><td colspan="4" class="text-muted" style="text-align: center;">El análisis de sensibilidad solo está disponible para soluciones óptimas factibles.</td></tr>';
      tbodyVariables.innerHTML = '<tr><td colspan="3" class="text-muted" style="text-align: center;">El análisis de sensibilidad solo está disponible para soluciones óptimas factibles.</td></tr>';
      return;
    }

    // Llenar Restricciones (Recursos)
    sol.sensitivity.constraints.forEach(c => {
      const tr = document.createElement('tr');
      // Limpiar representación visual del rango
      const lower = c.rangeLower === '0' ? '0' : c.rangeLower;
      tr.innerHTML = `
        <td><strong>Restricción ${c.index}</strong> (&ge; / &le; / =)</td>
        <td>${c.rhs}</td>
        <td><strong style="color: ${c.shadowPrice !== 0 ? 'var(--color-emerald)' : 'var(--text-muted)'};">${c.shadowPrice}</strong></td>
        <td>[${lower}, ${c.rangeUpper}]</td>
      `;
      tbodyConstraints.appendChild(tr);
    });

    // Llenar Variables (Coeficientes Z)
    sol.sensitivity.variables.forEach(v => {
      const tr = document.createElement('tr');
      // Subíndice
      const styledName = v.name.replace(/(\d+)/g, '<sub>$1</sub>');
      tr.innerHTML = `
        <td><strong>${styledName}</strong></td>
        <td>${v.currentCoefficient}</td>
        <td>[${v.rangeLower}, ${v.rangeUpper}]</td>
      `;
      tbodyVariables.appendChild(tr);
    });
  }

  // --- DIBUJAR GRÁFICO ---
  function drawGraph() {
    if (state.numVars === 2 && state.solution) {
      // Forzar dimensiones internas en el Canvas antes de dibujar para evitar distorsiones
      const dpr = window.devicePixelRatio || 1;
      const rect = grapher.canvas.getBoundingClientRect();
      
      // Ajustar dimensiones internas
      grapher.canvas.width = rect.width * dpr;
      grapher.canvas.height = rect.width * dpr; // Mantener cuadrado

      grapher.draw(
        state.solution.goal,
        state.objectiveCoeffs,
        state.constraintsData,
        state.solution
      );
    }
  }

  // --- GESTIONAR PESTAÑAS (TABS) ---
  window.switchTab = function(tabId) {
    // 1. Quitar clase activa de todos los botones de pestaña
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => btn.classList.remove('active'));

    // 2. Ocultar todos los contenidos de pestaña
    const tabContents = document.querySelectorAll('.tab-content');
    tabContents.forEach(content => content.classList.remove('active-content'));

    // 3. Activar pestaña pulsada
    // Encontrar botón correspondiente
    const clickedBtn = Array.from(tabButtons).find(btn => btn.getAttribute('onclick').includes(tabId));
    if (clickedBtn) clickedBtn.classList.add('active');

    // Activar contenido
    const activeContent = document.getElementById(tabId);
    if (activeContent) {
      activeContent.classList.add('active-content');
      
      // Si la pestaña elegida es la de Gráfica, dibujamos el gráfico en este momento exacto
      // para asegurar que el Canvas tenga sus dimensiones visibles listas.
      if (tabId === 'tab-graph') {
        setTimeout(drawGraph, 50); // Pequeño retraso para que se complete el renderizado CSS
      }
    }
  };
});
