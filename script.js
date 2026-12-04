/***************************************
 * ESTADO DE LA APLICACIÓN
 ***************************************/
let state = {
  location: "lima",
  documentType: "dni",
  installment: "1",
  fiberSpeed: null,
  sva: {
    fono: [],
    tv: [],
    mesh: [],
    winbox: [],
    extra: []
  }
};

let currentUbigeoValue = "";
let ubigeoDisplayText = "";

/***************************************
 * PRECIOS: PROMOS Y COMBOS HB
 ***************************************/
function redondear(n) {
  return Number(n.toFixed(2));
}

// Plan / combo vigente (las promos Black Friday vencen solas)
function itemVigente(item) {
  return !item || !item.vigencia || new Date() <= new Date(item.vigencia);
}

// Promo de la fibra sola (sin TV). RUC 20 nunca tiene promo.
function getFiberPromo(plan, documentType) {
  if (!plan || documentType === "ruc") return null;
  if (plan.tipo === "promo_condominio") return { precio: 1, meses: 2 };
  if (plan.pb_promo != null) return { precio: plan.pb_promo, meses: plan.meses || 1 };
  return null;
}

// Combo HB (internet + TV): devuelve el desglose o null si la combinación no existe en la lista.
// Servicio que define el combo HB: la TV elegida o, si no hay TV, Fonowin S/10 (plan 350 de Provincia)
function hbServicioElegido(sva) {
  if (sva.tv && sva.tv.length > 0) return sva.tv[0];
  if (sva.fono && sva.fono.includes("fono_10")) return "fono_10";
  return null;
}

function getHbPlan(location, speed, tvKey, documentType) {
  if (documentType === "ruc" || !tvKey) return null;
  const lista = (config.hb && config.hb[location]) || [];
  const e = lista.find(x => x.speed === speed && x.tv === tvKey && itemVigente(x));
  if (!e) return null;
  const tv = e.tvPrecio != null ? e.tvPrecio : HB_TV_PRECIO[tvKey];
  return {
    pb: redondear(e.total - tv),
    pb_promo: e.promo != null ? redondear(e.promo - tv) : null,
    tv: tv,
    servicio: tvKey === "fono_10" ? "Fonowin" : "TV",
    meses: e.meses || 2,
    boost: e.boost || null,
    total: e.total,
    totalPromo: e.promo
  };
}

function textoPorMeses(meses) {
  const n = String(meses).padStart(2, "0");
  return (meses === 1 ? "el primer" : "los primeros") +
    ` <strong class="bold-keyword"><span style="font-size:1.2em;">${n} ${meses === 1 ? "mes" : "meses"}</span></strong>`;
}

function textoMesesContrato(meses) {
  const n = String(meses).padStart(2, "0");
  const ordinal = { 1: "el primer", 2: "los dos primeros", 3: "los tres primeros" }[meses] || `los ${meses} primeros`;
  return ordinal +
    ` <strong class="bold-keyword"><span style="font-size:1.2em;">${n} ${meses === 1 ? "mes" : "meses"}</span></strong>`;
}

/***************************************
 * FUNCIONES AUXILIARES
 ***************************************/
function updateUbigeoDisplay() {
  const ubigeoInput = document.getElementById("ubigeoInput");
  if (ubigeoInput) {
    const currentUbigeoValue = ubigeoInput.value.trim();
    const parts = [];

    if (currentUbigeoValue.length >= 2) {
      const deptCode = currentUbigeoValue.substr(0, 2);
      const deptData = ubigeoData[deptCode];
      if (deptData) {
        parts.push(`Departamento: ${deptData.departamento}`);
        if (currentUbigeoValue.length >= 4) {
          const provCode = currentUbigeoValue.substr(2, 2);
          const provData = deptData.provincias[provCode];
          if (provData) {
            parts.push(`Provincia: ${provData.provincia}`);
            if (currentUbigeoValue.length >= 6) {
              const distCode = currentUbigeoValue.substr(4, 2);
              const distName = provData.distritos[distCode];
              if (distName) {
                parts.push(`Distrito: ${distName}`);
              }
            }
          }
        }
      }
    }
    const ubigeoDisplay = document.getElementById("ubigeoDisplay");
    if (ubigeoDisplay) {
      ubigeoDisplay.innerText = parts.join(", ");
    }
  }
}

function getSelectSpeedText(speed, tipo) {
  if (speed === 600) return "600 Mbps Gamer";
  if (speed === 850.1) return "850 Mbps PROMO CONDOMINIO ESTRENO";
  if (speed === 1000.1) return "1000 Mbps PROMO CONDOMINIO ESTRENO";
  if (speed === 1000.2) return "1000 Mbps Gamer";
  if (speed === 1500) return "1.5 GB";
  if (speed === 2000) return "2.0 GB";
  if (speed === 2500) return "2.5 GB";
  return speed + " Mbps";
}

function getDisplaySpeed(speed) {
  if (speed === 850.1) return 850;
  if (speed === 1000.1 || speed === 1000.2) return 1000;
  if (speed === 1500) return "1.5 GB";
  if (speed === 2000) return "2.0 GB";
  if (speed === 2500) return "2.5 GB";
  return speed;
}

function getSVALabelAndDescription(optionKey, documentType) {
  for (let category in svaConstants) {
    if (svaConstants[category][optionKey]) {
      let description = svaConstants[category][optionKey].description;
      let label = svaConstants[category][optionKey].label;

      if (documentType === 'ruc') {
        description = description.replace(
          /<strong style="font-weight: bold; color: black;">Su nombre completo es<\/strong> <br>/g,
          '<strong style="font-weight: bold; color: black;">Nombre de la empresa (Razón social)</strong> <br>'
        );
        description = description.replace(
          /<strong style="font-weight: bold; color: black;">Su número de Documento de Identidad \/ CE \/ RUC \(10…\)<\/strong><br>/g,
          '<strong style="font-weight: bold; color: black;">Número de RUC (20…)</strong><br>'
        );
      }
      return { label: label, description: description };
    }
  }
  return { label: "", description: "" };
}

/***************************************
 * RENDERIZADO
 ***************************************/
function renderFiberPlans() {
  const fiberGrid = document.getElementById("fiberPlansGrid");
  let speeds = [];
  
  if (state.location === "lima") {
    speeds = state.documentType === "ruc" 
      ? [750, 850, 1000]
      : [500, 600, 750, 850, 850.1, 1000, 1000.1, 1000.2, 1500, 2000, 2500];
  } else {
    speeds = state.documentType === "ruc"
      ? [550, 750, 1000]
      : [350, 450, 550, 750, 1000, 1000.1, 600, 1000.2];
  }
  
  speeds = speeds.filter(speed => itemVigente(config.pricing[state.location][speed]));
  
  fiberGrid.innerHTML = speeds.map(speed => {
    const plan = config.pricing[state.location][speed];
    const isSelected = state.fiberSpeed === speed;
    let promoHTML = "";
    
    if (state.documentType !== "ruc") {
      const promoCard = getFiberPromo(plan, state.documentType);
      if (promoCard) {
        promoHTML = `<div class="fiber-promo">S/ ${promoCard.precio} ${promoCard.meses === 1 ? "1er mes" : "x " + promoCard.meses + " meses"}</div>`;
      }
    }
    
    return `
      <div class="fiber-card ${isSelected ? 'selected' : ''}" data-fiber="${speed}">
        <div class="fiber-name">${getSelectSpeedText(speed, state.location)}</div>
        <div class="fiber-price">S/ ${plan.pb}</div>
        ${promoHTML}
      </div>
    `;
  }).join('');
  
  fiberGrid.querySelectorAll('.fiber-card').forEach(card => {
    card.addEventListener('click', function() {
      state.fiberSpeed = parseFloat(this.getAttribute('data-fiber'));
      renderFiberPlans();
      updateContract();
    });
  });
}

// Paramount+ y Universal+ solo con DGO; KIT WIFI PRO solo en Lima.
function extraDisponible(key) {
  if (key === "paramount_plus" || key === "universal_plus") {
    return state.sva.tv.some(k => k === "dgo_hogar" || k === "dgo_full");
  }
  if (key === "kit_wifi_pro") {
    return state.location === "lima";
  }
  return true;
}

function extraMotivo(key) {
  if (key === "kit_wifi_pro") return "Solo disponible en Lima";
  return "Solo disponible si contrata DGO";
}

function limpiarExtrasNoDisponibles() {
  state.sva.extra = state.sva.extra.filter(extraDisponible);
}

function updateSvaChips() {
  limpiarExtrasNoDisponibles();
  document.querySelectorAll('.chip-sva').forEach(chip => {
    const service = chip.getAttribute('data-service');
    const key = chip.getAttribute('data-key');
    
    if (service === 'extra' && key) {
      const disponible = extraDisponible(key);
      chip.classList.toggle('active', state.sva.extra.includes(key));
      chip.classList.toggle('disabled', !disponible);
      chip.title = disponible ? "" : extraMotivo(key);
    } else if (service === 'tv' && key) {
      chip.classList.toggle('active', state.sva.tv.includes(key));
    } else if (service === 'fono') {
      chip.classList.toggle('active', state.sva.fono.length > 0);
    } else if (service === 'mesh') {
      chip.classList.toggle('active', state.sva.mesh.length > 0);
    } else if (service === 'winbox') {
      chip.classList.toggle('active', state.sva.winbox.length > 0);
    }
  });
}

/***************************************
 * MODAL SVA
 ***************************************/
function openSvaModal(service) {
  const modal = document.getElementById("svaModal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  
  const serviceNames = {
    fono: "Fonowin",
    mesh: "Mesh",
    winbox: "Winbox"
  };
  
  modalTitle.textContent = `Seleccionar ${serviceNames[service]}`;
  
  const options = svaConstants[service];
  const isRadio = service === "fono" || service === "winbox";
  
  modalBody.innerHTML = Object.keys(options).map(key => {
    const option = options[key];
    const isSelected = state.sva[service].includes(key);
    const inputType = isRadio ? 'radio' : 'checkbox';
    const inputName = isRadio ? service : '';
    
    return `
      <div class="option-item ${isSelected ? 'selected' : ''}" data-key="${key}">
        <input type="${inputType}" ${inputName ? `name="${inputName}"` : ''} value="${key}" ${isSelected ? 'checked' : ''}>
        <span>${option.label}</span>
      </div>
    `;
  }).join('');
  
  modal.classList.remove('hidden');
  modal.setAttribute('data-service', service);
  
  modalBody.querySelectorAll('.option-item').forEach(item => {
    item.addEventListener('click', function(e) {
      const input = this.querySelector('input');
      const itemKey = this.getAttribute('data-key');
      // Si el clic fue directo sobre el input, el navegador ya lo marcó/desmarcó: no invertir otra vez
      if (e.target !== input) input.checked = !input.checked;
      
      if (isRadio) {
        modalBody.querySelectorAll('.option-item').forEach(i => i.classList.remove('selected'));
        if (input.checked) this.classList.add('selected');
      } else {
        this.classList.toggle('selected', input.checked);
        if (input.checked) {
          // Opciones excluyentes (ej: 1 Mesh y 2 Mesh en comodato): al marcar una se desmarca la otra
          (svaMutualExclusionRules[service] || []).forEach(group => {
            if (!group.includes(itemKey)) return;
            group.forEach(otherKey => {
              if (otherKey === itemKey) return;
              const other = modalBody.querySelector(`.option-item[data-key="${otherKey}"]`);
              if (other) {
                other.classList.remove('selected');
                other.querySelector('input').checked = false;
              }
            });
          });
        }
      }
    });
  });
}

function closeSvaModal(save = false) {
  const modal = document.getElementById("svaModal");
  const service = modal.getAttribute('data-service');
  
  if (save) {
    const selectedInputs = modal.querySelectorAll('input:checked');
    state.sva[service] = Array.from(selectedInputs).map(input => input.value);
    
    if (service === "mesh") {
      const groups = svaMutualExclusionRules.mesh || [];
      const selected = [...state.sva.mesh];
      selected.forEach(value => {
        groups.forEach(group => {
          if (group.includes(value)) {
            group.forEach(item => {
              if (item !== value) {
                const index = state.sva.mesh.indexOf(item);
                if (index > -1) state.sva.mesh.splice(index, 1);
              }
            });
          }
        });
      });
    }
    
    updateSvaChips();
    updateContract();
  }
  
  modal.classList.add('hidden');
}

/***************************************
 * GENERAR SPEECH
 ***************************************/
function generateSpeech(plan, fiberSpeed, documentType, selectedSvaOptions, installmentOption) {
  const planName = getDisplaySpeed(fiberSpeed);
  const isGamer = plan.tipo === "gamer_descuento50" || fiberSpeed === 600 || fiberSpeed === 1000.2;
  
  const hb = getHbPlan(state.location, fiberSpeed, hbServicioElegido(selectedSvaOptions), documentType);
  const promoFibra = hb
    ? (hb.pb_promo != null ? { precio: hb.pb_promo, meses: hb.meses } : null)
    : getFiberPromo(plan, documentType);
  
  let precioFibraBase = hb ? hb.pb : (plan.pb || 0);
  let precioFibraDescuento = 0;
  let tieneDctoFibra = false;
  let textoDuracionDescuento = "el primer mes";
  
  if (promoFibra) {
    tieneDctoFibra = true;
    precioFibraDescuento = promoFibra.precio;
    textoDuracionDescuento = promoFibra.meses === 1 ? "el primer mes" : `los primeros ${promoFibra.meses} meses`;
  }
  
  let servicios = [];
  let precioTvBase = 0;
  let precioTvDescuento = 0;
  let servicioTv = "";
  let tieneDctoTv = false;
  
  if (selectedSvaOptions.tv && selectedSvaOptions.tv.length > 0) {
    const tvKey = selectedSvaOptions.tv[0];
    servicioTv = svaConstants.tv[tvKey].label;
    servicios.push(servicioTv);
    
    const tvDesc = svaConstants.tv[tvKey].description;
    const matchPrecio = tvDesc.match(/El precio mensual de la suscripción es de <strong class="bold-keyword">S\/ ([0-9.]+)<\/strong>/);
    if (matchPrecio) {
      // En un combo HB la TV tiene precio fijo; fuera de HB va a precio de lista (sin descuento)
      precioTvBase = hb ? hb.tv : parseFloat(matchPrecio[1]);
      precioTvDescuento = precioTvBase;
    }
  }
  
  let precioFonoBase = 0;
  let precioFonoDescuento = 0;
  let servicioFono = "";
  let tieneDctoFono = false;
  
  if (selectedSvaOptions.fono && selectedSvaOptions.fono.length > 0) {
    const fonoKey = selectedSvaOptions.fono[0];
    servicioFono = "Fonowin";
    servicios.push(servicioFono);
    precioFonoBase = 10;
    
    if (fonoKey === "fono_1_promo") {
      tieneDctoFono = true;
      precioFonoDescuento = 1;
    } else {
      precioFonoDescuento = 10;
    }
  }
  
  let equipos = [];
  let precioEquipos = 0;
  let cantidadMesh = 0;
  let cantidadWinbox = 0;
  
  if (selectedSvaOptions.mesh && selectedSvaOptions.mesh.length > 0) {
    selectedSvaOptions.mesh.forEach(meshKey => {
      if (meshKey === "mesh_1") {
        cantidadMesh += 1;
        precioEquipos += 9.9;
      } else if (meshKey === "mesh_2") {
        cantidadMesh += 2;
        precioEquipos += 19.8;
      } else if (meshKey === "mesh_gratis") {
        cantidadMesh += 1;
      } else if (meshKey === "mesh_gratis_2") {
        cantidadMesh += 2;
      }
    });
  }
  
  if (cantidadMesh > 0) {
    equipos.push(cantidadMesh === 1 ? "1 Mesh" : `${cantidadMesh} Mesh`);
  }
  
  if (selectedSvaOptions.winbox && selectedSvaOptions.winbox.length > 0) {
    selectedSvaOptions.winbox.forEach(winboxKey => {
      if (winboxKey === "winbox_1") {
        cantidadWinbox += 1;
        precioEquipos += 20;
      } else if (winboxKey === "winbox_2") {
        cantidadWinbox += 2;
        precioEquipos += 40;
      }
    });
  }
  
  if (cantidadWinbox > 0) {
    equipos.push(cantidadWinbox === 1 ? "1 Winbox" : `${cantidadWinbox} Winbox`);
  }
  
  let precioRegularTotal = precioFibraBase + precioTvBase + precioFonoBase + precioEquipos;
  let precioDescuentoTotal = 0;
  
  if (tieneDctoFibra || tieneDctoTv || tieneDctoFono) {
    if (plan.tipo === "promo_condominio") {
      precioDescuentoTotal = 1 + precioFonoDescuento + precioEquipos;
    } else {
      precioDescuentoTotal = precioFibraDescuento + precioTvDescuento + precioFonoDescuento + precioEquipos;
    }
  }
  
  let speechText = `<strong>(Nombre del cliente)</strong>, queremos asegurarnos de que tengas toda la información clara desde el inicio. Antes de la lectura del contrato, voy a confirmarte `;
  
  if (equipos.length > 0) {
    speechText += `el plan, servicios y equipos contratados:<br><br>`;
  } else {
    speechText += `el plan y servicios contratados:<br><br>`;
  }
  
  if (isGamer) {
    speechText += `Es un plan Gamer de <strong class="bold-keyword">${planName} Mbps</strong>`;
  } else {
    speechText += `Es un plan de <strong class="bold-keyword">${planName} Mbps</strong>`;
  }
  
  if (hb && hb.boost) {
    speechText += `, con aumento de velocidad a <strong class="bold-keyword">${hb.boost.mbps} Mbps</strong> durante los primeros <strong class="bold-keyword">${hb.boost.meses} meses</strong>`;
  }
  
  if (servicios.length > 0) {
    if (servicios.length === 1) {
      speechText += `, con el servicio de <strong class="bold-keyword">${servicios[0]}</strong>`;
    } else {
      speechText += `, con los servicios de <strong class="bold-keyword">${servicios.join(" y ")}</strong>`;
    }
  }
  
  if (equipos.length > 0) {
    speechText += `, y los equipos <strong class="bold-keyword">${equipos.join(" y ")}</strong>`;
  }
  
  if (documentType === "ruc") {
    speechText += `. El precio mensual es de <strong class="bold-keyword">S/ ${precioRegularTotal.toFixed(2)}</strong>`;
  } else {
    if (tieneDctoFibra || tieneDctoTv || tieneDctoFono) {
      speechText += `, por un precio promocional de <strong class="bold-keyword">S/ ${precioDescuentoTotal.toFixed(2)}</strong> durante ${textoDuracionDescuento}. Luego de este periodo, pagarás el precio regular de <strong class="bold-keyword">S/ ${precioRegularTotal.toFixed(2)}</strong>`;
    } else {
      speechText += `, por un precio regular de <strong class="bold-keyword">S/ ${precioRegularTotal.toFixed(2)}</strong>`;
    }
  }
  
  if (documentType === "ruc") {
    if (installmentOption === "1") {
      speechText += ` y el precio de instalación es de <strong class="bold-keyword">S/ 120.00</strong> incluido IGV, con un precio promocional de <strong class="bold-keyword">S/ 60.00</strong>`;
    } else if (installmentOption === "3") {
      speechText += ` y el precio de instalación es de <strong class="bold-keyword">S/ 120.00</strong> incluido IGV, el cual puedes fraccionar en tres (03) cuotas sin intereses`;
    }
  }
  
  speechText += `.<br><br>`;
  
  const extrasElegidos = selectedSvaOptions.extra || [];
  if (extrasElegidos.length > 0) {
    const partes = extrasElegidos.map(k => {
      if (k === "paramount_plus") return `<strong class="bold-keyword">Paramount+</strong> por <strong class="bold-keyword">S/ 22.00</strong> al mes`;
      if (k === "universal_plus") return `<strong class="bold-keyword">Universal+</strong> por <strong class="bold-keyword">S/ 35.00</strong> al mes`;
      if (k === "kit_wifi_pro") return `el <strong class="bold-keyword">KIT WIFI PRO</strong> (Mesh Wi-Fi 6) con un pago adelantado de <strong class="bold-keyword">S/ 169.00</strong>`;
      return "";
    }).filter(Boolean);
    speechText += `Adicionalmente, contratas ${partes.join(", ")}, que se facturan aparte del precio de tu plan.<br><br>`;
  }
  
  if (servicioTv) {
    if (servicioTv.includes("WINTV")) {
      speechText += `También, comentarte que el servicio de televisión digital que brinda WIN incluye únicamente acceso a <strong class="bold-keyword">WINTV</strong>.<br>`;
    } else if (servicioTv.includes("DGO")) {
      speechText += `También, comentarte que el servicio de televisión digital que brinda WIN incluye únicamente acceso a <strong class="bold-keyword">DGO</strong>.<br>`;
    }
  }
  
  speechText += `<br>¿Es correcto?<br><strong class="bold-keyword">(CLIENTE RESPONDE).</strong><br><br>Ahora procederé con la lectura de contrato.`;
  
  return speechText;
}

/***************************************
 * GENERAR CONTRATO
 ***************************************/
function updateContract() {
  const emptyState = document.getElementById('emptyState');
  const contractWrapper = document.getElementById('contractWrapper');
  
  if (!state.fiberSpeed) {
    emptyState.classList.remove('hidden');
    contractWrapper.classList.add('hidden');
    return;
  }
  
  emptyState.classList.add('hidden');
  contractWrapper.classList.remove('hidden');
  
  moment.locale("es");
  const currentDate = moment();
  const plan = config.pricing[state.location][state.fiberSpeed];
  
  let summaryText = `${state.location.toUpperCase()} - ${state.documentType === "ruc" ? "RUC 20" : "DNI/CE/RUC 10"} - ${getSelectSpeedText(state.fiberSpeed, state.location)}`;
  
  if (state.documentType === "ruc") {
    summaryText += ` - Instalación ${state.installment} ${state.installment === "1" ? "cuota" : "cuotas"}`;
  }
  
  let svaParts = [];
  Object.keys(state.sva).forEach(category => {
    if (state.sva[category].length > 0) {
      const labels = state.sva[category].map(key => svaConstants[category][key].label);
      svaParts.push(labels.join(" / "));
    }
  });
  if (svaParts.length > 0) {
    summaryText += " + " + svaParts.join(" + ");
  }
  
  const hbResumen = getHbPlan(state.location, state.fiberSpeed, hbServicioElegido(state.sva), state.documentType);
  if (hbResumen && hbResumen.boost) {
    summaryText += `<br><span style="font-size:0.85em;">Sube a ${hbResumen.boost.mbps} Mbps x ${hbResumen.boost.meses} meses</span>`;
  }
  if (hbResumen) {
    summaryText += hbResumen.totalPromo != null
      ? `<br><span style="font-size:0.85em;">Combo HB: S/ ${hbResumen.totalPromo.toFixed(2)} x ${hbResumen.meses} meses (internet S/ ${hbResumen.pb_promo.toFixed(2)} + ${hbResumen.servicio} S/ ${hbResumen.tv.toFixed(2)}), luego S/ ${hbResumen.total.toFixed(2)} (internet S/ ${hbResumen.pb.toFixed(2)} + ${hbResumen.servicio} S/ ${hbResumen.tv.toFixed(2)})</span>`
      : `<br><span style="font-size:0.85em;">Combo HB sin promo: S/ ${hbResumen.total.toFixed(2)} (internet S/ ${hbResumen.pb.toFixed(2)} + ${hbResumen.servicio} S/ ${hbResumen.tv.toFixed(2)})</span>`;
  } else if (state.documentType !== "ruc" && state.sva.tv.length > 0) {
    summaryText += `<br><span style="font-size:0.85em; color:#b45309;">⚠ Esta combinación no está en la lista de planes HB: la TV va a precio de lista.</span>`;
  }
  
  document.getElementById("planSummary").innerHTML = summaryText;
  
  let datosText = "";
  if (state.documentType === "ruc") {
    datosText = `<p>
        Nombre de la empresa (Razón social)<br>
        Datos del representante legal (Nombre completo, DNI)<br>
        Número de RUC (20…)<br>
        Correo electrónico para el envío de recibos<br>
        Su número de contacto<br>
        Dirección en la que se instalará el servicio
    </p>`;
  } else {
    datosText = `<p>
      Su nombre completo es<br>
      Su número de documento de identidad / CE / RUC (10…)<br>
      <div style="display: flex; align-items: center; margin: 4px 0;">
        <span style="margin-right: 8px;">Lugar y Fecha de Nacimiento</span>
        <input type="text" id="ubigeoInput" placeholder="Ubigeo" oninput="updateUbigeoDisplay()" style="width: 120px; padding: 4px; border: 1px solid #ccc; border-radius: 4px;" value="${currentUbigeoValue}">
        <span id="ubigeoDisplay" style="margin-left: 4px; font-size: 0.875rem; color: #4a5568;">${ubigeoDisplayText}</span>
      </div>
      Correo electrónico para el envío de recibos<br>
      Su número telefónico es<br>
      Dirección en la que se instalará el servicio
    </p>`;
  }
  
  const hbContrato = getHbPlan(state.location, state.fiberSpeed, hbServicioElegido(state.sva), state.documentType);
  const pbContrato = hbContrato ? hbContrato.pb : plan.pb;
  const promoContrato = hbContrato
    ? (hbContrato.pb_promo != null ? { precio: hbContrato.pb_promo, meses: hbContrato.meses } : null)
    : getFiberPromo(plan, state.documentType);
  
  let pricingText = `El precio mensual es de <strong class="bold-keyword"><span style="font-size:1.2em;">S/ ${pbContrato}</span></strong> incluye I.G.V.`;
  if (hbContrato && hbContrato.boost) {
    const b = hbContrato.boost;
    pricingText += `<br><br>Por promoción, los <strong class="bold-keyword"><span style="font-size:1.2em;">${String(b.meses).padStart(2, "0")}</span></strong> primeros meses incrementamos tu velocidad a <strong class="bold-keyword"><span style="font-size:1.2em;">${b.mbps} Mbps</span></strong> de carga y descarga, con un mínimo garantizado de <strong class="bold-keyword"><span style="font-size:1.2em;">${b.minimo} Mbps</span></strong> de carga y descarga`;
    if (promoContrato) {
      pricingText += ` y pagarás un precio promocional de <strong class="bold-keyword"><span style="font-size:1.2em;">S/ ${promoContrato.precio}</span></strong> (incluye I.G.V.) por ${textoPorMeses(promoContrato.meses)}`;
    }
    pricingText += `; vencidos estos plazos, se aplicarán las condiciones regulares de tu plan contratado.`;
  } else if (promoContrato) {
    pricingText += `<br><br>Por promoción, ${textoMesesContrato(promoContrato.meses)}, pagarás a un precio promocional de <strong class="bold-keyword"><span style="font-size:1.2em;">S/ ${promoContrato.precio}</span></strong> (incluye I.G.V.); vencidos estos plazos, se aplicarán las condiciones regulares de tu plan contratado.`;
  }
  
  let installationText = "";
  if (state.documentType === "ruc") {
    if (state.installment === "1") {
      installationText = `<p>El precio de instalación es de <strong class="bold-keyword">S/ 120.00</strong> incluido IGV, con un precio promocional de <strong class="bold-keyword">S/ 60.00</strong>.</p>`;
    } else if (state.installment === "3") {
      installationText = `<p>El precio de instalación es de <strong class="bold-keyword">S/ 120.00</strong> incluido IGV, el cual puedes fraccionar en tres (03) cuotas sin intereses.</p>`;
    }
  }
  
  const tvSVA = state.sva.tv;
  const meshSVA = state.sva.mesh;
  const winboxSVA = state.sva.winbox;
  
  let reconnectionSection = `
    <div class="contract-section">
      <p>La tarifa de reconexión es de <strong class="bold-keyword">S/ 4.58</strong>, incluye I.G.V.</p>
  `;
  
  if (state.sva.fono.length > 0) {
    const option = state.sva.fono[0];
    const { label, description } = getSVALabelAndDescription(option, state.documentType);
    reconnectionSection += `
      <div class="mt-3">
        <h3 class="font-bold text-base">FIJO</h3>
        <p class="text-gray-900">${description}</p>
      </div>
    `;
  }
  reconnectionSection += `</div>`;
  
  let svaOrderedSections = "";
  
  if (tvSVA.length > 0) {
    svaOrderedSections += `<div class="contract-section"><div class="mt-3 border-t pt-3">`;
    tvSVA.forEach((sva) => {
      const { label, description } = getSVALabelAndDescription(sva, state.documentType);
      let finalDescription = description;
      if (hbContrato && sva === state.sva.tv[0]) {
        // Combo HB: la TV va a su precio fijo dentro del plan
        finalDescription = description.replace(
          /El precio mensual de la suscripción es de <strong class="bold-keyword">S\/ ([0-9.]+)<\/strong>/g,
          `El precio mensual de la suscripción es de <strong class="bold-keyword">S/ ${hbContrato.tv.toFixed(2)}</strong>`
        );
      }
      svaOrderedSections += `<h3 class="text-lg font-bold mt-2">${label}</h3><p class="mt-1">${finalDescription}</p>`;
    });
    svaOrderedSections += `</div></div>`;
  }
  
  if (meshSVA.length > 0) {
    svaOrderedSections += `<div class="contract-section"><div class="mt-3 border-t pt-3">`;
    meshSVA.forEach((sva) => {
      const { label, description } = getSVALabelAndDescription(sva, state.documentType);
      svaOrderedSections += `<h3 class="text-lg font-bold mt-2">${label}</h3><p class="mt-1">${description}</p>`;
    });
    svaOrderedSections += `</div></div>`;
  }
  
  if (winboxSVA.length > 0) {
    svaOrderedSections += `<div class="contract-section"><div class="mt-3 border-t pt-3">`;
    winboxSVA.forEach((sva) => {
      const { label, description } = getSVALabelAndDescription(sva, state.documentType);
      svaOrderedSections += `<h3 class="text-lg font-bold mt-2">${label}</h3><p class="mt-1">${description}</p>`;
    });
    svaOrderedSections += `</div></div>`;
  }
  
  const extraSVA = state.sva.extra;
  if (extraSVA.length > 0) {
    svaOrderedSections += `<div class="contract-section"><div class="mt-3 border-t pt-3">`;
    extraSVA.forEach((sva) => {
      const { label, description } = getSVALabelAndDescription(sva, state.documentType);
      svaOrderedSections += `<h3 class="text-lg font-bold mt-2">${label}</h3><p class="mt-1">${description}</p>`;
    });
    svaOrderedSections += `</div></div>`;
  }
  
  let contractHTML = `
    <div class="fade-in">
      <div class="contract-section speech-section">
        <p class="font-bold text-base mb-2">SPEECH:</p>
        <p>${generateSpeech(plan, state.fiberSpeed, state.documentType, state.sva, state.installment)}</p>
      </div>
      
      <p class="text-sm">
        Hoy ${currentDate.format("DD")} de ${currentDate.format("MMMM")} del ${currentDate.format("YYYY")}, en la ciudad de LIMA, usted contrata con WIN, para ello me brinda los siguientes datos:
      </p>
      ${datosText}
      
      <div class="contract-section">
        <h3 class="font-bold text-base">FIBRA</h3>
        <p>
          El servicio de internet fijo postpago de WIN es ilimitado, 100% fibra óptica, con velocidad simétrica de <strong class="bold-keyword"><span style="font-size:1.2em;">${getDisplaySpeed(state.fiberSpeed)} Mbps</span></strong> de carga y descarga, con un mínimo garantizado de <strong class="bold-keyword"><span style="font-size:1.2em;">${plan.vm} Mbps</span></strong> de carga y descarga, incluye un equipo terminal router y conector en comodato, el cual deberá devolver en buenas condiciones; caso contrario, pagarás su valor. El contrato tendrá plazo indeterminado y podrá ser resuelto de acuerdo a la normativa de condiciones de uso.
        </p>
        <br>
        <p>${pricingText}</p>
      </div>
      
      ${state.documentType === "ruc" ? installationText : ""}
      
      ${reconnectionSection}
      
      <div class="contract-section">
        <p>
          La fecha de facturación es el <strong class="bold-keyword">11</strong> de cada mes, y la fecha de vencimiento es el <strong class="bold-keyword">28</strong> del mismo mes.
        </p>
        <br>
        <p>
          Le agradeceré que diga fuerte y claramente que <strong class="bold-keyword">SÍ ACEPTA</strong> los términos de la presente contratación. <strong class="bold-keyword">CLIENTE RESPONDE SI</strong>.
        </p>
        <br>
        <p>
          WIN realizará el tratamiento de datos personales para gestiones relacionadas con el servicio, se almacenarán tus datos en nuestro Banco de Datos de clientes de acuerdo a la normativa vigente. Podrás ejercer tus derechos ARCO escribiendo al correo protecciondedatos@win.pe. Para más información visita win.pe/protección-de-datos.
        </p>
        <br>
        <p>
          ¿Declaras conocer la Política de Privacidad y autorizas de forma previa, expresa, informada e inequívoca el tratamiento de datos personales? <strong class="bold-keyword">CLIENTE RESPONDE SI</strong>.
        </p>
        <br>
        <p>
          ¿Aceptas el envío de comunicaciones comerciales, publicitarias y encuestas? <strong class="bold-keyword">CLIENTE RESPONDE SI/NO</strong>.
        </p>
      </div>
      
      ${svaOrderedSections}
      
      <div class="contract-section">
        <p class="mt-3 text-center font-bold text-blue-600">BIENVENIDO A LA FAMILIA WIN.</p>
      </div>
    </div>
  `;
  
  document.getElementById("contractContent").innerHTML = contractHTML;
}

/***************************************
 * INICIALIZACIÓN
 ***************************************/
document.addEventListener("DOMContentLoaded", function() {
  renderFiberPlans();
  updateSvaChips();
  updateContract();
  
  // Botones de ubicación
  document.querySelectorAll('[data-location]').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('[data-location]').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      state.location = this.getAttribute('data-location');
      state.fiberSpeed = null;
      state.sva = { fono: [], tv: [], mesh: [], winbox: [], extra: [] };
      renderFiberPlans();
      updateSvaChips();
      updateContract();
    });
  });
  
  // Botones de tipo de documento
  document.querySelectorAll('[data-doctype]').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('[data-doctype]').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      state.documentType = this.getAttribute('data-doctype');
      
      const installmentSection = document.getElementById('installmentSection');
      if (state.documentType === "ruc") {
        installmentSection.classList.remove('hidden');
      } else {
        installmentSection.classList.add('hidden');
      }
      
      state.fiberSpeed = null;
      state.sva = { fono: [], tv: [], mesh: [], winbox: [], extra: [] };
      renderFiberPlans();
      updateSvaChips();
      updateContract();
    });
  });
  
  // Botones de instalación
  document.querySelectorAll('[data-installment]').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('[data-installment]').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      state.installment = this.getAttribute('data-installment');
      updateContract();
    });
  });
  
  // Chips de SVA
  document.querySelectorAll('.chip-sva').forEach(chip => {
    chip.addEventListener('click', function() {
      const service = this.getAttribute('data-service');
      const key = this.getAttribute('data-key');
      
      if (service === 'tv' && key) {
        if (state.sva.tv.includes(key)) {
          state.sva.tv = [];
        } else {
          state.sva.tv = [key];
        }
        updateSvaChips();
        updateContract();
      } else if (service === 'extra' && key) {
        if (!extraDisponible(key)) return;
        if (state.sva.extra.includes(key)) {
          state.sva.extra = state.sva.extra.filter(k => k !== key);
        } else {
          state.sva.extra.push(key);
        }
        updateSvaChips();
        updateContract();
      } else if (service === 'fono' || service === 'mesh' || service === 'winbox') {
        openSvaModal(service);
      }
    });
  });
  
  // Modal SVA
  document.getElementById('btnCloseModal').addEventListener('click', () => closeSvaModal(false));
  document.getElementById('btnCancel').addEventListener('click', () => closeSvaModal(false));
  document.getElementById('btnSave').addEventListener('click', () => closeSvaModal(true));
  
  // Planes frecuentes
  document.querySelectorAll('.btn-frequent').forEach(btn => {
    btn.addEventListener('click', function() {
      const fiber = parseFloat(this.getAttribute('data-fiber'));
      const svaData = JSON.parse(this.getAttribute('data-sva'));
      if (!config.pricing[state.location][fiber]) return; // ese plan no existe en esta ubicación
      
      state.fiberSpeed = fiber;
      state.sva = { fono: [], tv: [], mesh: [], winbox: [], extra: [] };
      
      svaData.forEach(optionKey => {
        for (const category in svaConstants) {
          if (svaConstants[category][optionKey]) {
            state.sva[category].push(optionKey);
            break;
          }
        }
      });
      
      renderFiberPlans();
      updateSvaChips();
      updateContract();
    });
  });
});
