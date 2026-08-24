const RIS_PATIENT_SOURCE_KEY = "lghMedicationOrdersV1";
const SUPPLY_PATIENT_DIRECTORY_KEY = "lghMedicalSupplyPatientsV1";
const SUPPLY_USAGE_KEY = "lghMedicalSupplyUsageV1";
const SUPPLY_INVENTORY_KEY = "lghMedicalSupplyInventoryV1";
const SUPPLY_RECON_META_KEY = "lghMedicalSupplyReconciliationMetaV1";
const SUPPLY_CATALOG_KEY = "lghMedicalSupplyCatalogV1";
const SUPPLY_PACKAGES_KEY = "lghMedicalSupplyPackagesV1";
const DEFAULT_SUPPLY_CATALOG = [["Syringe 1 mL","piece"],["Syringe 3 mL","piece"],["Syringe 5 mL","piece"],["Syringe 10 mL","piece"],["Hypodermic Needle","piece"],["IV Cannula","piece"],["IV Administration Set","set"],["Disposable Gloves","pair"],["Gauze Pad","piece"],["Cotton Ball","piece"],["Micropore Tape","roll"],["Surgical Mask","piece"],["Suction Catheter","piece"],["Urine Bag","piece"],["Nasogastric Tube","piece"]].map(([name,uom])=>({name,uom}));

const SHIFTS = ["AM", "PM", "NIGHT"];
const DEFAULT_ENTRY_ROWS = 5;
const PRINT_ROWS_PER_PAGE = 36;

let patientDirectory = [];
let selectedPatientKey = null;
let selectedShift = "AM";
let activeView = "dashboardView";

const query = new URLSearchParams(window.location.search);
const integrationToken = query.get("token") || "";

function parseStoredJson(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value === null || value === undefined ? fallback : value;
    } catch (error) {
        return fallback;
    }
}

function writeStoredJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        showSyncNotice("The browser could not save the supply data. Check browser storage permissions.", true);
        return false;
    }
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function textValue(value) {
    return String(value ?? "").trim();
}

function numberValue(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function hashText(value) {
    let hash = 2166136261;
    const string = String(value || "");
    for (let index = 0; index < string.length; index++) {
        hash ^= string.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}

function getSupplyCatalog(){const saved=parseStoredJson(SUPPLY_CATALOG_KEY,null);return Array.isArray(saved)&&saved.length?saved.map(i=>({name:textValue(i.name),uom:textValue(i.uom)})).filter(i=>i.name):clone(DEFAULT_SUPPLY_CATALOG)}
function saveSupplyCatalog(items){writeStoredJson(SUPPLY_CATALOG_KEY,items);renderSupplyCatalog();renderSupplyManager();renderSupplyPackageSelect()}
function renderSupplyCatalog(){const list=document.getElementById("supplyCatalog");if(list)list.innerHTML=getSupplyCatalog().map(i=>`<option value="${escapeHtml(i.name)}" label="${escapeHtml(i.uom)}"></option>`).join("")}

function normalizeSupplyPackage(raw,index=0){
    const safe=raw&&typeof raw==="object"?raw:{};
    const items=Array.isArray(safe.items)?safe.items.map(item=>({itemName:textValue(item.itemName||item.name),uom:textValue(item.uom),quantity:numberValue(item.quantity)})).filter(item=>item.itemName&&item.uom&&item.quantity>0):[];
    return {id:textValue(safe.id)||`PKG-${Date.now()}-${index}`,name:textValue(safe.name),items};
}
function getSupplyPackages(){
    const saved=parseStoredJson(SUPPLY_PACKAGES_KEY,[]);
    return Array.isArray(saved)?saved.map(normalizeSupplyPackage).filter(pkg=>pkg.name&&pkg.items.length):[];
}
function saveSupplyPackages(packages){
    const clean=(Array.isArray(packages)?packages:[]).map(normalizeSupplyPackage).filter(pkg=>pkg.name&&pkg.items.length);
    writeStoredJson(SUPPLY_PACKAGES_KEY,clean);
    renderSupplyPackageSelect();
    renderSavedPackageCards();
}
function renderSupplyPackageSelect(){
    const select=document.getElementById("supplyPackageSelect");
    if(!select)return;
    const packages=getSupplyPackages();
    select.innerHTML='<option value="">SELECT PACKAGE</option>'+packages.map(pkg=>`<option value="${escapeHtml(pkg.id)}">${escapeHtml(pkg.name)} (${pkg.items.length} item${pkg.items.length===1?"":"s"})</option>`).join("");
}
function openSupplyManager(){
    document.getElementById("supplyManager").hidden=false;
    renderSupplyManager();
    renderSavedPackageCards();
    if(!document.querySelector("#packageBuilderRows tr"))startNewSupplyPackage();
    setTimeout(()=>document.getElementById("newSupplyName")?.focus(),0);
}
function closeSupplyManager(){document.getElementById("supplyManager").hidden=true}
function renderSupplyManager(){const body=document.getElementById("supplyManagerRows");if(body)body.innerHTML=getSupplyCatalog().map((i,n)=>`<tr><td>${escapeHtml(i.name)}</td><td>${escapeHtml(i.uom||"—")}</td><td><button type="button" class="danger-link" onclick="removeCatalogSupply(${n})">REMOVE</button></td></tr>`).join("")}
function addCatalogSupply(){const name=textValue(document.getElementById("newSupplyName")?.value),uom=textValue(document.getElementById("newSupplyUom")?.value);if(!name){alert("Enter a supply name.");return}const items=getSupplyCatalog();if(items.some(i=>i.name.toLowerCase()===name.toLowerCase())){alert("That supply is already in the catalog.");return}items.push({name,uom});items.sort((a,b)=>a.name.localeCompare(b.name));saveSupplyCatalog(items);document.getElementById("newSupplyName").value="";document.getElementById("newSupplyUom").value=""}
function removeCatalogSupply(index){const items=getSupplyCatalog();items.splice(index,1);saveSupplyCatalog(items)}
function resetSupplyCatalog(){if(confirm("Restore the original supply catalog?"))saveSupplyCatalog(clone(DEFAULT_SUPPLY_CATALOG))}

function packageItemOptions(selectedName=""){
    const selected=textValue(selectedName).toLowerCase();
    return '<option value="">Select supply</option>'+getSupplyCatalog().map(item=>`<option value="${escapeHtml(item.name)}" ${item.name.toLowerCase()===selected?"selected":""}>${escapeHtml(item.name)}</option>`).join("");
}
function addPackageBuilderRow(values={}){
    const body=document.getElementById("packageBuilderRows");
    if(!body)return;
    const tr=document.createElement("tr");
    tr.innerHTML=`<td><select class="package-item-select">${packageItemOptions(values.itemName)}</select></td><td><input class="package-uom-input" type="text" value="${escapeHtml(values.uom||"")}" placeholder="UOM"></td><td><input class="package-qty-input" type="number" min="0.01" step="0.01" value="${numberValue(values.quantity)||1}"></td><td><button type="button" class="danger-link package-row-remove">REMOVE</button></td>`;
    const select=tr.querySelector(".package-item-select");
    select.addEventListener("change",()=>{
        const match=getSupplyCatalog().find(item=>item.name.toLowerCase()===textValue(select.value).toLowerCase());
        if(match)tr.querySelector(".package-uom-input").value=match.uom;
    });
    tr.querySelector(".package-row-remove").addEventListener("click",()=>{tr.remove();if(!body.children.length)addPackageBuilderRow();});
    body.appendChild(tr);
    if(values.itemName&&!textValue(values.uom))select.dispatchEvent(new Event("change"));
}
function startNewSupplyPackage(){
    const name=document.getElementById("packageNameInput");
    const body=document.getElementById("packageBuilderRows");
    if(name){name.value="";delete name.dataset.editingId;}
    if(body)body.innerHTML="";
    addPackageBuilderRow();
    const status=document.getElementById("packageEditorStatus");if(status)status.textContent="";
}
function collectPackageBuilderItems(){
    const items=[];const errors=[];
    document.querySelectorAll("#packageBuilderRows tr").forEach((tr,index)=>{
        const itemName=textValue(tr.querySelector(".package-item-select")?.value);
        const uom=textValue(tr.querySelector(".package-uom-input")?.value);
        const quantity=numberValue(tr.querySelector(".package-qty-input")?.value);
        if(!itemName&&!uom)return;
        if(!itemName||!uom||quantity<=0){errors.push(index+1);return;}
        const existing=items.find(item=>item.itemName.toLowerCase()===itemName.toLowerCase()&&item.uom.toLowerCase()===uom.toLowerCase());
        if(existing)existing.quantity+=quantity;else items.push({itemName,uom,quantity});
    });
    return {items,errors};
}
function saveSupplyPackage(){
    const nameInput=document.getElementById("packageNameInput");
    const name=textValue(nameInput?.value);
    if(!name){alert("Enter a package name.");nameInput?.focus();return;}
    const result=collectPackageBuilderItems();
    if(result.errors.length){alert(`Complete the supply, UOM, and quantity on package row${result.errors.length>1?"s":""} ${result.errors.join(", ")}.`);return;}
    if(!result.items.length){alert("Add at least one supply to the package.");return;}
    const packages=getSupplyPackages();
    const editingId=textValue(nameInput?.dataset.editingId);
    if(packages.some(pkg=>pkg.name.toLowerCase()===name.toLowerCase()&&pkg.id!==editingId)){alert("A package with that name already exists.");return;}
    if(editingId){
        const index=packages.findIndex(pkg=>pkg.id===editingId);
        if(index>=0)packages[index]={id:editingId,name,items:result.items};
    }else{
        packages.push({id:`PKG-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name,items:result.items});
    }
    packages.sort((a,b)=>a.name.localeCompare(b.name));
    saveSupplyPackages(packages);
    startNewSupplyPackage();
    const status=document.getElementById("packageEditorStatus");if(status)status.textContent=`${name} saved.`;
}
function editSupplyPackage(packageId){
    const pkg=getSupplyPackages().find(item=>item.id===packageId);if(!pkg)return;
    const name=document.getElementById("packageNameInput"),body=document.getElementById("packageBuilderRows");
    if(name){name.value=pkg.name;name.dataset.editingId=pkg.id;}
    if(body)body.innerHTML="";
    pkg.items.forEach(addPackageBuilderRow);
    document.getElementById("packageNameInput")?.focus();
}
function removeSupplyPackage(packageId){
    const packages=getSupplyPackages(),pkg=packages.find(item=>item.id===packageId);if(!pkg)return;
    if(!confirm(`Remove supply package “${pkg.name}”?`))return;
    saveSupplyPackages(packages.filter(item=>item.id!==packageId));
    if(document.getElementById("packageNameInput")?.dataset.editingId===packageId)startNewSupplyPackage();
}
function renderSavedPackageCards(){
    const wrap=document.getElementById("savedPackageCards");if(!wrap)return;
    const packages=getSupplyPackages();
    wrap.innerHTML=packages.length?packages.map(pkg=>`<article class="saved-package-card"><div><strong>${escapeHtml(pkg.name)}</strong><small>${pkg.items.map(item=>`${formatNumber(item.quantity)} ${escapeHtml(item.uom)} ${escapeHtml(item.itemName)}`).join(" · ")}</small></div><div class="package-card-actions"><button type="button" class="secondary-btn compact-btn" onclick="editSupplyPackage('${escapeHtml(pkg.id)}')">EDIT</button><button type="button" class="danger-link" onclick="removeSupplyPackage('${escapeHtml(pkg.id)}')">REMOVE</button></div></article>`).join(""):'<div class="empty-state manager-empty-state">No supply packages saved yet.</div>';
}
function applySelectedSupplyPackage(){
    const select=document.getElementById("supplyPackageSelect");
    const packageId=textValue(select?.value);if(!packageId)return;
    const pkg=getSupplyPackages().find(item=>item.id===packageId);
    if(!pkg){select.value="";return;}
    const body=document.getElementById("usageRows");
    const blankRows=[...body.querySelectorAll("tr")].filter(tr=>!textValue(tr.querySelector(".item-name-input")?.value)&&!textValue(tr.querySelector(".uom-input")?.value)&&!textValue(tr.querySelector(".quantity-input")?.value)&&!textValue(tr.querySelector(".remarks-input")?.value));
    pkg.items.forEach((item,index)=>{
        const tr=blankRows[index];
        if(tr){
            tr.querySelector(".item-name-input").value=item.itemName;
            tr.querySelector(".uom-input").value=item.uom;
            tr.querySelector(".quantity-input").value=item.quantity;
            tr.querySelector(".remarks-input").value=pkg.name;
        }else addUsageRow({...item,remarks:pkg.name});
    });
    renumberUsageRows();updateDraftTotals();
    document.getElementById("entrySaveStatus").textContent=`${pkg.name} added to ${selectedShift==="NIGHT"?"Night":selectedShift} shift. Review quantities, then save.`;
    select.value="";
}

function makePatientKey(patientName, hospitalNo) {
    const hospital = textValue(hospitalNo).toUpperCase();
    const name = textValue(patientName).toUpperCase();
    const source = hospital ? `HN|${hospital}` : `NAME|${name}`;
    return `P-${hashText(source)}-${source.length}`;
}

function makeItemKey(itemName, uom) {
    const source = `${textValue(itemName).toUpperCase()}|${textValue(uom).toUpperCase()}`;
    return `I-${hashText(source)}-${source.length}`;
}

function localDateString(date = new Date()) {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
}

function formatDate(dateString) {
    if (!dateString) return "—";
    const parts = String(dateString).split("-").map(Number);
    const date = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    return new Intl.DateTimeFormat("en-PH", {
        year: "numeric",
        month: "long",
        day: "numeric"
    }).format(date);
}

function formatNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "0";
    return Number.isInteger(number) ? String(number) : number.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function normalizeRoomNumber(value) {
    return textValue(value);
}

function roomSortValue(value) {
    const room = normalizeRoomNumber(value);
    return room || "ZZZZZZ-UNASSIGNED";
}

function compareRooms(a, b) {
    return roomSortValue(a).localeCompare(
        roomSortValue(b),
        undefined,
        { numeric: true, sensitivity: "base" }
    );
}

function normalizePatientList(patients) {
    const unique = new Map();
    (Array.isArray(patients) ? patients : []).forEach(item => {
        const patientName = textValue(item?.patientName);
        const hospitalNo = textValue(item?.hospitalNo);
        const roomNumber = normalizeRoomNumber(item?.roomNumber);
        if (!patientName && !hospitalNo) return;

        const patientKey = makePatientKey(patientName, hospitalNo);
        if (!unique.has(patientKey)) {
            unique.set(patientKey, { patientKey, patientName, hospitalNo, roomNumber });
        } else {
            const existing = unique.get(patientKey);
            if (patientName && !existing.patientName) existing.patientName = patientName;
            if (hospitalNo && !existing.hospitalNo) existing.hospitalNo = hospitalNo;
            if (roomNumber) existing.roomNumber = roomNumber;
        }
    });

    return [...unique.values()].sort((a, b) =>
        compareRooms(a.roomNumber, b.roomNumber) ||
        a.patientName.localeCompare(b.patientName, undefined, { sensitivity: "base" })
    );
}

function importPatients(patients, sourceLabel) {
    patientDirectory = normalizePatientList(patients);
    writeStoredJson(SUPPLY_PATIENT_DIRECTORY_KEY, patientDirectory);
    renderPatientDirectory();
    showSyncNotice(
        `${patientDirectory.length} patient${patientDirectory.length === 1 ? "" : "s"} loaded${sourceLabel ? ` ${sourceLabel}` : ""}. Patient name, hospital number, and room number were imported.`,
        false
    );
}

function loadPatientsFromLocalRis() {
    const orders = parseStoredJson(RIS_PATIENT_SOURCE_KEY, []);
    if (Array.isArray(orders)) {
        importPatients(orders.map(order => ({
            patientName: order?.patientName || "",
            hospitalNo: order?.hospitalNo || "",
            roomNumber: order?.roomNumber || ""
        })), "from the RIS menu");
        return true;
    }
    return false;
}

function showSyncNotice(message, warning) {
    const notice = document.getElementById("syncNotice");
    if (!notice) return;
    notice.textContent = message || "";
    notice.classList.toggle("is-visible", Boolean(message));
    notice.classList.toggle("is-warning", Boolean(warning));
}

function requestPatientsFromOpener() {
    if (window.opener && !window.opener.closed && integrationToken) {
        showSyncNotice("Refreshing the patient directory from the RIS menu…", false);
        window.opener.postMessage({
            type: "RIS_MEDICAL_SUPPLIES_READY",
            token: integrationToken
        }, "*");
        return true;
    }
    return false;
}

function refreshPatientsFromRis() {
    if (!requestPatientsFromOpener()) {
        const refreshed = loadPatientsFromLocalRis();
        if (!refreshed) {
            showSyncNotice("Open this module from the RIS main menu to refresh its patient directory.", true);
        }
    }
}

window.addEventListener("message", event => {
    const data = event.data || {};
    if (data.type !== "RIS_MEDICAL_SUPPLIES_DATA" || data.token !== integrationToken) return;
    importPatients(data.patients || [], "from the RIS menu");
});

window.addEventListener("storage", event => {
    if (event.key === RIS_PATIENT_SOURCE_KEY && activeView === "dashboardView") {
        loadPatientsFromLocalRis();
    }
});

function getWorkingDate() {
    return document.getElementById("workingDate")?.value || localDateString();
}

function getUsageStore() {
    const store = parseStoredJson(SUPPLY_USAGE_KEY, {});
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
}

function setUsageStore(store) {
    return writeStoredJson(SUPPLY_USAGE_KEY, store);
}

function getDateUsage(date = getWorkingDate()) {
    const store = getUsageStore();
    const day = store[date];
    return day && typeof day === "object" && !Array.isArray(day) ? day : {};
}

function normalizeShiftRows(rows) {
    return (Array.isArray(rows) ? rows : [])
        .map(row => ({
            itemName: textValue(row?.itemName),
            uom: textValue(row?.uom),
            quantity: numberValue(row?.quantity),
            remarks: textValue(row?.remarks)
        }))
        .filter(row => row.itemName && row.uom && row.quantity > 0);
}

function normalizedDayRecord(record, patient) {
    const safe = record && typeof record === "object" ? record : {};
    return {
        patientName: textValue(safe.patientName || patient?.patientName),
        hospitalNo: textValue(safe.hospitalNo || patient?.hospitalNo),
        roomNumber: normalizeRoomNumber(safe.roomNumber || patient?.roomNumber),
        shifts: {
            AM: normalizeShiftRows(safe.shifts?.AM),
            PM: normalizeShiftRows(safe.shifts?.PM),
            NIGHT: normalizeShiftRows(safe.shifts?.NIGHT)
        },
        updatedAt: safe.updatedAt || ""
    };
}

function getPatientDayRecord(patientKey, date = getWorkingDate()) {
    const patient = getPatientsForDate(date).find(item => item.patientKey === patientKey);
    const record = getDateUsage(date)[patientKey];
    return normalizedDayRecord(record, patient);
}

function shiftQuantity(rows) {
    return normalizeShiftRows(rows).reduce((sum, row) => sum + numberValue(row.quantity), 0);
}

function patientDayQuantity(record) {
    return SHIFTS.reduce((sum, shift) => sum + shiftQuantity(record?.shifts?.[shift]), 0);
}

function getPatientsForDate(date = getWorkingDate()) {
    const byKey = new Map(normalizePatientList(patientDirectory).map(patient => [patient.patientKey, patient]));
    const dayUsage = getDateUsage(date);

    Object.entries(dayUsage).forEach(([patientKey, rawRecord]) => {
        const record = normalizedDayRecord(rawRecord, null);
        if (!byKey.has(patientKey)) {
            byKey.set(patientKey, {
                patientKey,
                patientName: record.patientName,
                hospitalNo: record.hospitalNo,
                roomNumber: record.roomNumber
            });
        }
    });

    return [...byKey.values()];
}

function aggregateRowsByItem(shiftRows) {
    const items = new Map();
    SHIFTS.forEach(shift => {
        normalizeShiftRows(shiftRows?.[shift]).forEach(row => {
            const itemKey = makeItemKey(row.itemName, row.uom);
            if (!items.has(itemKey)) {
                items.set(itemKey, {
                    itemKey,
                    itemName: row.itemName,
                    uom: row.uom,
                    shifts: { AM: 0, PM: 0, NIGHT: 0 },
                    totalUsed: 0
                });
            }
            const item = items.get(itemKey);
            item.shifts[shift] += row.quantity;
            item.totalUsed += row.quantity;
        });
    });
    return [...items.values()].sort((a, b) =>
        a.itemName.localeCompare(b.itemName, undefined, { sensitivity: "base" }) ||
        a.uom.localeCompare(b.uom, undefined, { sensitivity: "base" })
    );
}

function aggregateDateUsage(date = getWorkingDate()) {
    const totals = new Map();
    const dayUsage = getDateUsage(date);

    Object.values(dayUsage).forEach(rawRecord => {
        const record = normalizedDayRecord(rawRecord, null);
        aggregateRowsByItem(record.shifts).forEach(row => {
            if (!totals.has(row.itemKey)) {
                totals.set(row.itemKey, clone(row));
                return;
            }
            const item = totals.get(row.itemKey);
            SHIFTS.forEach(shift => {
                item.shifts[shift] += row.shifts[shift];
            });
            item.totalUsed += row.totalUsed;
        });
    });

    return [...totals.values()].sort((a, b) =>
        a.itemName.localeCompare(b.itemName, undefined, { sensitivity: "base" }) ||
        a.uom.localeCompare(b.uom, undefined, { sensitivity: "base" })
    );
}

function currentDayPatientCount(date = getWorkingDate()) {
    const dayUsage = getDateUsage(date);
    return Object.values(dayUsage).filter(record => patientDayQuantity(normalizedDayRecord(record, null)) > 0).length;
}

function getReconciliationMetaStore() {
    const store = parseStoredJson(SUPPLY_RECON_META_KEY, {});
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
}

function getReconciliationMeta(date = getWorkingDate()) {
    const meta = getReconciliationMetaStore()[date];
    return meta && typeof meta === "object" ? meta : {};
}

function renderDashboardStats(patients) {
    const date = getWorkingDate();
    const activePatients = patients.filter(patient =>
        patientDayQuantity(getPatientDayRecord(patient.patientKey, date)) > 0
    );
    const supplies = aggregateDateUsage(date);
    const totalUsed = supplies.reduce((sum, item) => sum + item.totalUsed, 0);
    const meta = getReconciliationMeta(date);

    document.getElementById("dashboardStats").innerHTML = `
        <div class="stat-card"><span>Patients in directory</span><strong>${patients.length}</strong></div>
        <div class="stat-card"><span>Patients with entries</span><strong>${activePatients.length}</strong></div>
        <div class="stat-card"><span>Total units used</span><strong>${formatNumber(totalUsed)}</strong></div>
        <div class="stat-card"><span>Unique supply items</span><strong>${supplies.length}</strong></div>
        <div class="stat-card"><span>Day status</span><strong>${meta.finalizedAt ? "Finalized" : "Open"}</strong></div>
    `;
}

function patientCardMarkup(patient, record) {
    const shiftTotals = Object.fromEntries(SHIFTS.map(shift => [shift, shiftQuantity(record.shifts[shift])]));
    const total = SHIFTS.reduce((sum, shift) => sum + shiftTotals[shift], 0);
    return `
        <article class="patient-card">
            <div>
                <h4>${escapeHtml(patient.patientName || "Unnamed Patient")}</h4>
                <p class="hospital-number">Hospital No.: ${escapeHtml(patient.hospitalNo || "Not provided")}</p>
                <p class="room-number">Room: ${escapeHtml(patient.roomNumber || "Unassigned")}</p>
                <div class="shift-badges">
                    ${SHIFTS.map(shift => `
                        <span class="shift-badge ${shiftTotals[shift] > 0 ? "has-usage" : ""}">
                            ${shift === "NIGHT" ? "NIGHT" : shift}: ${formatNumber(shiftTotals[shift])}
                        </span>
                    `).join("")}
                </div>
            </div>
            <div class="patient-usage-total"><strong>${formatNumber(total)}</strong><span>Day total</span></div>
            <button type="button" onclick="openPatient('${patient.patientKey}')">${total > 0 ? "VIEW / UPDATE SUPPLY USAGE" : "RECORD SUPPLY USAGE"}</button>
        </article>
    `;
}

function roomGroupMarkup(items) {
    const grouped = new Map();
    items.forEach(item => {
        const roomLabel = normalizeRoomNumber(item.patient.roomNumber) || "Unassigned Room";
        if (!grouped.has(roomLabel)) grouped.set(roomLabel, []);
        grouped.get(roomLabel).push(item);
    });

    return [...grouped.entries()]
        .sort(([roomA], [roomB]) => {
            if (roomA === "Unassigned Room") return 1;
            if (roomB === "Unassigned Room") return -1;
            return compareRooms(roomA, roomB);
        })
        .map(([roomLabel, roomItems]) => `
            <section class="room-patient-group">
                <div class="room-group-heading">
                    <div>
                        <span class="room-group-kicker">ROOM</span>
                        <h4>${escapeHtml(roomLabel)}</h4>
                    </div>
                    <span class="room-patient-count">${roomItems.length} patient${roomItems.length === 1 ? "" : "s"}</span>
                </div>
                <div class="patient-grid">
                    ${roomItems.map(item => patientCardMarkup(item.patient, item.record)).join("")}
                </div>
            </section>
        `).join("");
}

function renderPatientDirectory() {
    if (!document.getElementById("usedPatientList")) return;
    const date = getWorkingDate();
    const search = textValue(document.getElementById("patientSearch")?.value).toLowerCase();
    const sortMode = document.getElementById("patientSort")?.value || "NAME";
    let patients = getPatientsForDate(date);

    patients = patients.filter(patient =>
        !search ||
        patient.patientName.toLowerCase().includes(search) ||
        patient.hospitalNo.toLowerCase().includes(search) ||
        normalizeRoomNumber(patient.roomNumber).toLowerCase().includes(search)
    );

    patients.sort((a, b) => {
        if (sortMode === "ROOM") {
            return compareRooms(a.roomNumber, b.roomNumber) ||
                a.patientName.localeCompare(b.patientName, undefined, { sensitivity: "base" });
        }
        if (sortMode === "HOSPITAL") {
            return a.hospitalNo.localeCompare(b.hospitalNo, undefined, { numeric: true, sensitivity: "base" });
        }
        if (sortMode === "USAGE") {
            const totalDifference = patientDayQuantity(getPatientDayRecord(b.patientKey, date)) -
                patientDayQuantity(getPatientDayRecord(a.patientKey, date));
            if (totalDifference !== 0) return totalDifference;
        }
        return a.patientName.localeCompare(b.patientName, undefined, { sensitivity: "base" });
    });

    const used = [];
    const unused = [];
    patients.forEach(patient => {
        const record = getPatientDayRecord(patient.patientKey, date);
        (patientDayQuantity(record) > 0 ? used : unused).push({ patient, record });
    });

    document.getElementById("usedPatientCount").textContent = used.length;
    document.getElementById("unusedPatientCount").textContent = unused.length;
    document.getElementById("usedPatientList").innerHTML = used.length
        ? roomGroupMarkup(used)
        : '<div class="empty-state room-list-empty">No patients have supply entries for this date.</div>';
    document.getElementById("unusedPatientList").innerHTML = unused.length
        ? roomGroupMarkup(unused)
        : '<div class="empty-state room-list-empty">No patients are waiting for a supply entry.</div>';

    renderDashboardStats(getPatientsForDate(date));
}

function showView(viewId) {
    ["dashboardView", "patientEntryView", "reconciliationView"].forEach(id => {
        document.getElementById(id).hidden = id !== viewId;
    });
    activeView = viewId;
    document.getElementById("mainMenuButton").style.display = viewId === "dashboardView" ? "none" : "inline-flex";
    document.getElementById("reconciliationButton").style.display = viewId === "reconciliationView" ? "none" : "inline-flex";
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function showSupplyMainMenu() {
    selectedPatientKey = null;
    showView("dashboardView");
    renderPatientDirectory();
}

function handleDateChange() {
    selectedPatientKey = null;
    renderPatientDirectory();
    if (activeView === "reconciliationView") renderReconciliation();
}

function openPatient(patientKey) {
    const patient = getPatientsForDate().find(item => item.patientKey === patientKey);
    if (!patient) {
        alert("Patient record was not found in the supply directory.");
        return;
    }
    selectedPatientKey = patientKey;
    selectedShift = "AM";
    showView("patientEntryView");
    document.getElementById("entryPatientName").textContent = patient.patientName || "Unnamed Patient";
    document.getElementById("entryHospitalNo").textContent = patient.hospitalNo || "Not provided";
    document.getElementById("entryRoomNumber").textContent = patient.roomNumber || "Unassigned";
    document.getElementById("entryDateLabel").textContent = formatDate(getWorkingDate());
    document.getElementById("entrySaveStatus").textContent = "";
    selectShift("AM");
}

function getSelectedPatient() {
    return getPatientsForDate().find(item => item.patientKey === selectedPatientKey) || null;
}

function selectShift(shift) {
    if (!SHIFTS.includes(shift) || !selectedPatientKey) return;
    selectedShift = shift;
    document.querySelectorAll(".shift-tab").forEach(button => {
        button.classList.toggle("is-active", button.dataset.shift === shift);
    });
    document.getElementById("shiftEntryTitle").textContent = `${shift === "NIGHT" ? "Night" : shift} Shift Supply Entries`;
    renderSupplyPackageSelect();
    renderUsageRows();
    renderPatientShiftTotals();
    renderPatientItemSummary();
}

function renderUsageRows() {
    const tbody = document.getElementById("usageRows");
    tbody.innerHTML = "";
    const record = getPatientDayRecord(selectedPatientKey);
    const rows = normalizeShiftRows(record.shifts[selectedShift]);
    const count = Math.max(DEFAULT_ENTRY_ROWS, rows.length);
    for (let index = 0; index < count; index++) addUsageRow(rows[index] || {});
    updateDraftTotals();
}

function addUsageRow(values = {}) {
    const tbody = document.getElementById("usageRows");
    const tr = document.createElement("tr");
    tr.innerHTML = `
        <td class="row-number"></td>
        <td><input class="item-name-input" type="text" list="supplyCatalog" value="${escapeHtml(values.itemName || "")}" placeholder="Search or type supply item"></td>
        <td><input class="uom-input" type="text" value="${escapeHtml(values.uom || "")}" placeholder="pc, box, roll"></td>
        <td><input class="quantity-input" type="number" min="0" step="0.01" value="${values.quantity ? escapeHtml(values.quantity) : ""}" placeholder="0"></td>
        <td><input class="remarks-input" type="text" value="${escapeHtml(values.remarks || "")}" placeholder="Optional remarks"></td>
        <td class="row-action-cell"><button type="button" class="row-delete-btn" aria-label="Remove supply row">×</button></td>
    `;
    tr.querySelectorAll("input").forEach(input => input.addEventListener("input", updateDraftTotals));
    tr.querySelector(".item-name-input").addEventListener("change", event => {
        const match = getSupplyCatalog().find(item => item.name.toLowerCase() === textValue(event.target.value).toLowerCase());
        const uom = tr.querySelector(".uom-input");
        if (match && uom && !textValue(uom.value)) uom.value = match.uom;
        updateDraftTotals();
    });
    tr.querySelector(".row-delete-btn").addEventListener("click", () => {
        tr.remove();
        renumberUsageRows();
        if (!tbody.children.length) addUsageRow();
        updateDraftTotals();
    });
    tbody.appendChild(tr);
    renumberUsageRows();
}

function renumberUsageRows() {
    document.querySelectorAll("#usageRows tr").forEach((row, index) => {
        row.querySelector(".row-number").textContent = index + 1;
    });
}

function collectUsageRows(options = {}) {
    const rows = [];
    const errors = [];
    document.querySelectorAll("#usageRows tr").forEach((tr, index) => {
        const itemName = textValue(tr.querySelector(".item-name-input")?.value);
        const uom = textValue(tr.querySelector(".uom-input")?.value);
        const rawQuantity = textValue(tr.querySelector(".quantity-input")?.value);
        const quantity = Number(rawQuantity);
        const remarks = textValue(tr.querySelector(".remarks-input")?.value);
        const hasAnyValue = itemName || uom || rawQuantity || remarks;
        if (!hasAnyValue) return;

        if (!itemName || !uom || !Number.isFinite(quantity) || quantity <= 0) {
            if (!options.ignoreInvalid) errors.push(index + 1);
            return;
        }
        rows.push({ itemName, uom, quantity, remarks });
    });
    return { rows, errors };
}

function getDraftPatientRecord() {
    const record = getPatientDayRecord(selectedPatientKey);
    if (!selectedPatientKey || !document.getElementById("usageRows")?.children.length) return record;
    record.shifts[selectedShift] = collectUsageRows({ ignoreInvalid: true }).rows;
    return record;
}

function updateDraftTotals() {
    const draftRows = collectUsageRows({ ignoreInvalid: true }).rows;
    document.getElementById("currentShiftTotal").textContent = formatNumber(shiftQuantity(draftRows));
    renderPatientShiftTotals(true);
    renderPatientItemSummary(true);
}

function renderPatientShiftTotals(useDraft = false) {
    if (!selectedPatientKey) return;
    const record = useDraft ? getDraftPatientRecord() : getPatientDayRecord(selectedPatientKey);
    const totals = Object.fromEntries(SHIFTS.map(shift => [shift, shiftQuantity(record.shifts[shift])]));
    document.getElementById("amShiftTotal").textContent = formatNumber(totals.AM);
    document.getElementById("pmShiftTotal").textContent = formatNumber(totals.PM);
    document.getElementById("nightShiftTotal").textContent = formatNumber(totals.NIGHT);
    document.getElementById("patientDayTotal").textContent = `Day total: ${formatNumber(totals.AM + totals.PM + totals.NIGHT)}`;
}

function renderPatientItemSummary(useDraft = false) {
    if (!selectedPatientKey) return;
    const record = useDraft ? getDraftPatientRecord() : getPatientDayRecord(selectedPatientKey);
    const items = aggregateRowsByItem(record.shifts);
    document.getElementById("patientSummaryRows").innerHTML = items.length
        ? items.map(item => `
            <tr>
                <td>${escapeHtml(item.itemName)}</td>
                <td>${escapeHtml(item.uom)}</td>
                <td>${formatNumber(item.shifts.AM)}</td>
                <td>${formatNumber(item.shifts.PM)}</td>
                <td>${formatNumber(item.shifts.NIGHT)}</td>
                <td>${formatNumber(item.totalUsed)}</td>
            </tr>
        `).join("")
        : '<tr><td colspan="6" class="empty-state">No saved supply entries for this patient and date.</td></tr>';
}

function saveCurrentShift() {
    const patient = getSelectedPatient();
    if (!patient) return;
    const result = collectUsageRows();
    if (result.errors.length) {
        alert(`Complete the item name, unit, and a quantity greater than zero on row${result.errors.length > 1 ? "s" : ""} ${result.errors.join(", ")}.`);
        return;
    }

    const date = getWorkingDate();
    const store = getUsageStore();
    store[date] = store[date] && typeof store[date] === "object" ? store[date] : {};
    const record = normalizedDayRecord(store[date][patient.patientKey], patient);
    record.patientName = patient.patientName;
    record.hospitalNo = patient.hospitalNo;
    record.roomNumber = patient.roomNumber;
    record.shifts[selectedShift] = result.rows;
    record.updatedAt = new Date().toISOString();
    store[date][patient.patientKey] = record;

    if (!setUsageStore(store)) return;
    invalidateFinalizedDay(date);
    document.getElementById("entrySaveStatus").textContent = `${selectedShift === "NIGHT" ? "Night" : selectedShift} shift saved at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
    renderPatientShiftTotals();
    renderPatientItemSummary();
}

function getInventoryStore() {
    const store = parseStoredJson(SUPPLY_INVENTORY_KEY, {});
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
}

function getDateInventory(date = getWorkingDate()) {
    const store = getInventoryStore();
    return store[date] && typeof store[date] === "object" ? store[date] : {};
}

function setDateInventory(date, dayInventory) {
    const store = getInventoryStore();
    store[date] = dayInventory;
    return writeStoredJson(SUPPLY_INVENTORY_KEY, store);
}

function normalizeInventoryRecord(record, summary) {
    const safe = record && typeof record === "object" ? record : {};
    return {
        itemName: textValue(safe.itemName || summary?.itemName),
        uom: textValue(safe.uom || summary?.uom),
        stockPar: safe.stockPar === "" || safe.stockPar === undefined ? "" : numberValue(safe.stockPar),
        issuedQty: safe.issuedQty === "" || safe.issuedQty === undefined ? "" : numberValue(safe.issuedQty),
        physicalCount: safe.physicalCount === "" || safe.physicalCount === undefined ? "" : numberValue(safe.physicalCount),
        remarks: textValue(safe.remarks)
    };
}

function inventoryMath(summary, inventoryRecord) {
    const stockPar = numberValue(inventoryRecord.stockPar);
    const issuedQty = numberValue(inventoryRecord.issuedQty);
    const expectedBalance = stockPar + issuedQty - numberValue(summary.totalUsed);
    const physicalEntered = inventoryRecord.physicalCount !== "" && inventoryRecord.physicalCount !== null && inventoryRecord.physicalCount !== undefined;
    const variance = physicalEntered ? numberValue(inventoryRecord.physicalCount) - expectedBalance : "";
    return { stockPar, issuedQty, expectedBalance, physicalEntered, variance };
}

const META_FIELD_IDS = [
    "reconOffice", "reconPurpose",
    "requestedBy", "requestedDesignation", "requestedDate", "requestedTime",
    "approvedBy", "approvedDesignation", "approvedDate", "approvedTime",
    "issuedBy", "issuedDesignation", "issuedDate", "issuedTime",
    "receivedBy", "receivedDesignation", "receivedDate", "receivedTime"
];

function applyReconciliationMeta() {
    const date = getWorkingDate();
    const meta = getReconciliationMeta(date);
    META_FIELD_IDS.forEach(id => {
        const input = document.getElementById(id);
        if (!input) return;
        const fallback = id === "reconPurpose"
            ? "End-of-day inventory reconciliation"
            : id.endsWith("Date") ? date : "";
        input.value = meta[id] ?? fallback;
    });
}

function collectReconciliationMeta() {
    const meta = {};
    META_FIELD_IDS.forEach(id => {
        meta[id] = textValue(document.getElementById(id)?.value);
    });
    return meta;
}

function saveReconciliation(showMessage = true) {
    const date = getWorkingDate();
    const store = getReconciliationMetaStore();
    const existing = store[date] && typeof store[date] === "object" ? store[date] : {};
    store[date] = {
        ...existing,
        ...collectReconciliationMeta(),
        updatedAt: new Date().toISOString()
    };
    if (!writeStoredJson(SUPPLY_RECON_META_KEY, store)) return false;
    if (showMessage) alert("End-of-day reconciliation saved.");
    updateReconciliationStatus();
    return true;
}

function invalidateFinalizedDay(date = getWorkingDate()) {
    const store = getReconciliationMetaStore();
    if (!store[date]?.finalizedAt) return;
    store[date] = { ...store[date], finalizedAt: "", updatedAt: new Date().toISOString() };
    writeStoredJson(SUPPLY_RECON_META_KEY, store);
}

function showReconciliation() {
    selectedPatientKey = null;
    showView("reconciliationView");
    applyReconciliationMeta();
    renderReconciliation();
}

function reconciliationRowMarkup(summary, inventory) {
    const math = inventoryMath(summary, inventory);
    const varianceClass = math.variance === ""
        ? ""
        : math.variance === 0 ? "variance-balanced" : math.variance < 0 ? "variance-short" : "variance-over";
    return `
        <tr data-item-key="${summary.itemKey}">
            <td class="row-index"></td>
            <td class="item-cell">
                <strong>${escapeHtml(summary.itemName)}</strong>
                <small>AM ${formatNumber(summary.shifts.AM)} · PM ${formatNumber(summary.shifts.PM)} · Night ${formatNumber(summary.shifts.NIGHT)}</small>
            </td>
            <td>${escapeHtml(summary.uom)}</td>
            <td><input class="stock-input" type="number" min="0" step="0.01" value="${inventory.stockPar}" oninput="updateInventoryField(this, '${summary.itemKey}', 'stockPar')"></td>
            <td><input class="issued-input" type="number" min="0" step="0.01" value="${inventory.issuedQty}" oninput="updateInventoryField(this, '${summary.itemKey}', 'issuedQty')"></td>
            <td class="readonly-value used-value">${formatNumber(summary.totalUsed)}</td>
            <td class="readonly-value expected-value">${formatNumber(math.expectedBalance)}</td>
            <td><input class="physical-input" type="number" min="0" step="0.01" value="${inventory.physicalCount}" oninput="updateInventoryField(this, '${summary.itemKey}', 'physicalCount')"></td>
            <td class="readonly-value variance-value ${varianceClass}">${math.variance === "" ? "—" : formatNumber(math.variance)}</td>
            <td><input class="remarks-input" type="text" value="${escapeHtml(inventory.remarks)}" oninput="updateInventoryField(this, '${summary.itemKey}', 'remarks')"></td>
        </tr>
    `;
}

function renderReconciliation() {
    const date = getWorkingDate();
    const summaries = aggregateDateUsage(date);
    const inventory = getDateInventory(date);
    document.getElementById("reconciliationDateLabel").textContent = `${formatDate(date)} · Automatic consolidated use from every patient and shift.`;

    document.getElementById("reconciliationRows").innerHTML = summaries.length
        ? summaries.map(summary => reconciliationRowMarkup(summary, normalizeInventoryRecord(inventory[summary.itemKey], summary))).join("")
        : '<tr><td colspan="10" class="empty-state">No patient supply usage has been saved for this date.</td></tr>';

    document.querySelectorAll("#reconciliationRows tr[data-item-key]").forEach((row, index) => {
        row.querySelector(".row-index").textContent = index + 1;
    });
    renderReconciliationTotals();
    updateReconciliationStatus();
}

function updateInventoryField(input, itemKey, field) {
    const date = getWorkingDate();
    const summary = aggregateDateUsage(date).find(item => item.itemKey === itemKey);
    if (!summary) return;
    const inventory = getDateInventory(date);
    const record = normalizeInventoryRecord(inventory[itemKey], summary);
    record.itemName = summary.itemName;
    record.uom = summary.uom;
    record[field] = field === "remarks"
        ? textValue(input.value)
        : textValue(input.value) === "" ? "" : numberValue(input.value);
    inventory[itemKey] = record;
    setDateInventory(date, inventory);
    invalidateFinalizedDay(date);
    updateReconciliationRow(itemKey);
    renderReconciliationTotals();
    updateReconciliationStatus();
}

function updateReconciliationRow(itemKey) {
    const summary = aggregateDateUsage().find(item => item.itemKey === itemKey);
    const row = document.querySelector(`#reconciliationRows tr[data-item-key="${itemKey}"]`);
    if (!summary || !row) return;
    const inventory = normalizeInventoryRecord(getDateInventory()[itemKey], summary);
    const math = inventoryMath(summary, inventory);
    row.querySelector(".expected-value").textContent = formatNumber(math.expectedBalance);
    const varianceCell = row.querySelector(".variance-value");
    varianceCell.textContent = math.variance === "" ? "—" : formatNumber(math.variance);
    varianceCell.classList.remove("variance-balanced", "variance-short", "variance-over");
    if (math.variance !== "") {
        varianceCell.classList.add(math.variance === 0 ? "variance-balanced" : math.variance < 0 ? "variance-short" : "variance-over");
    }
}

function reconciliationSnapshot() {
    const date = getWorkingDate();
    const summaries = aggregateDateUsage(date);
    const inventory = getDateInventory(date);
    return summaries.map(summary => {
        const record = normalizeInventoryRecord(inventory[summary.itemKey], summary);
        return { ...summary, inventory: record, math: inventoryMath(summary, record) };
    });
}

function renderReconciliationTotals() {
    const rows = reconciliationSnapshot();
    const totals = rows.reduce((result, row) => {
        result.stock += row.math.stockPar;
        result.issued += row.math.issuedQty;
        result.used += row.totalUsed;
        result.expected += row.math.expectedBalance;
        if (row.math.physicalEntered) {
            result.physical += numberValue(row.inventory.physicalCount);
            result.variance += numberValue(row.math.variance);
        }
        return result;
    }, { stock: 0, issued: 0, used: 0, expected: 0, physical: 0, variance: 0 });

    document.getElementById("reconciliationTotals").innerHTML = rows.length ? `
        <tr>
            <td colspan="3">END-OF-DAY TOTAL</td>
            <td>${formatNumber(totals.stock)}</td>
            <td>${formatNumber(totals.issued)}</td>
            <td>${formatNumber(totals.used)}</td>
            <td>${formatNumber(totals.expected)}</td>
            <td>${formatNumber(totals.physical)}</td>
            <td>${formatNumber(totals.variance)}</td>
            <td></td>
        </tr>
    ` : "";
}

function getReconciliationState() {
    const rows = reconciliationSnapshot();
    const incomplete = rows.filter(row =>
        row.inventory.stockPar === "" ||
        row.inventory.issuedQty === "" ||
        !row.math.physicalEntered
    );
    const variances = rows.filter(row => row.math.physicalEntered && row.math.variance !== 0);
    const totalUsed = rows.reduce((sum, row) => sum + row.totalUsed, 0);
    const meta = getReconciliationMeta();
    let label = "Incomplete";
    if (rows.length && !incomplete.length) label = variances.length ? "With discrepancy" : "Balanced";
    if (meta.finalizedAt) label = variances.length ? "Finalized with discrepancy" : "Finalized / Balanced";
    return { rows, incomplete, variances, totalUsed, meta, label };
}

function updateReconciliationStatus() {
    const state = getReconciliationState();
    const statusClass = state.rows.length && !state.incomplete.length
        ? state.variances.length ? "alert" : "balanced"
        : "";
    document.getElementById("reconciliationStatus").innerHTML = `
        <div class="recon-status-card"><span>Patients recorded</span><strong>${currentDayPatientCount()}</strong></div>
        <div class="recon-status-card"><span>Supply items</span><strong>${state.rows.length}</strong></div>
        <div class="recon-status-card"><span>Total units used</span><strong>${formatNumber(state.totalUsed)}</strong></div>
        <div class="recon-status-card ${statusClass}"><span>Reconciliation status</span><strong>${escapeHtml(state.label)}</strong></div>
    `;
}

function finalizeReconciliation() {
    const state = getReconciliationState();
    if (!state.rows.length) {
        alert("There are no saved patient supply entries to reconcile for this date.");
        return;
    }
    if (state.incomplete.length) {
        alert(`Enter the Stock/Par Level, Issued Quantity, and Physical Count for all ${state.rows.length} supply item${state.rows.length === 1 ? "" : "s"} before finalizing the day. Enter 0 when none was issued.`);
        return;
    }
    const missingVarianceRemarks = state.variances.filter(row => !row.inventory.remarks);
    if (missingVarianceRemarks.length) {
        alert("Add remarks explaining each non-zero variance before finalizing the day.");
        return;
    }
    if (!saveReconciliation(false)) return;
    const date = getWorkingDate();
    const store = getReconciliationMetaStore();
    store[date] = {
        ...(store[date] || {}),
        ...collectReconciliationMeta(),
        finalizedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    writeStoredJson(SUPPLY_RECON_META_KEY, store);
    updateReconciliationStatus();
    alert(state.variances.length
        ? "End-of-day reconciliation finalized with recorded discrepancies."
        : "End-of-day reconciliation finalized and balanced.");
}

function staticSignatureMarkup(title, prefix, meta) {
    const name = meta[`${prefix}By`] || "";
    const designation = meta[`${prefix}Designation`] || "";
    const date = meta[`${prefix}Date`] || "";
    const time = meta[`${prefix}Time`] || "";
    return `
        <div class="print-signature-box">
            <h4>${escapeHtml(title)}:</h4>
            <div class="print-signature-line">${escapeHtml(name)}</div>
            <div class="print-designation">Designation: ${escapeHtml(designation)}</div>
            <div class="print-date-time"><span>Date: ${escapeHtml(date)}</span><span>Time: ${escapeHtml(time)}</span></div>
        </div>
    `;
}

function staticPrintRow(row, number) {
    if (!row) {
        return `<tr><td>${number}</td>${Array.from({ length: 7 }, () => "<td></td>").join("")}</tr>`;
    }

    const baseline = Number(row.inventory.stockPar || 0);
    const totalUsed = Number(row.totalUsed || 0);
    const stockAvailable = Math.max(baseline - totalUsed, 0);
    const requestedQty = Math.max(baseline - stockAvailable, 0);
    const issuedQty = row.inventory.issuedQty === "" ? "" : formatNumber(row.inventory.issuedQty);

    return `
        <tr>
            <td>${number}</td>
            <td class="print-item-cell">${escapeHtml(row.itemName)}</td>
            <td>${escapeHtml(row.uom)}</td>
            <td>${row.inventory.stockPar === "" ? "" : formatNumber(baseline)}</td>
            <td>${requestedQty === 0 ? "" : formatNumber(requestedQty)}</td>
            <td class="print-remarks-cell"></td>
            <td>${issuedQty}</td>
            <td class="print-remarks-cell"></td>
        </tr>
    `;
}

function printSheetMarkup(pageRows, pageIndex, pageCount, state, meta) {
    const padded = [...pageRows];
    while (padded.length < PRINT_ROWS_PER_PAGE) padded.push(null);
    const startNumber = pageIndex * PRINT_ROWS_PER_PAGE + 1;

    return `
        <section class="recon-print-sheet">
            <div class="print-form-header">
                <div class="print-form-logo">
                    <img src="RIS_2.0_HOSPITAL_LOGO.jpg" alt="Department of Health logo">
                </div>
                <div class="print-form-heading">
                    <div class="republic">Republic of the Philippines</div>
                    <div class="department">DEPARTMENT OF HEALTH</div>
                    <div class="hospital">LAS PIÑAS GENERAL HOSPITAL AND SATELLITE TRAUMA CENTER</div>
                    <div class="section">CENTRAL STERILE SERVICES DEPARTMENT &amp; CENTRAL SUPPLY ROOM</div>
                    <div class="form-title">Medical Supplies Order Form</div>
                </div>
                <div class="print-reference-grid">
                    <div class="print-reference-row">
                        <div class="print-reference-label">Reference Code:</div>
                        <div class="print-reference-value">HF CSR 003</div>
                    </div>
                    <div class="print-reference-row">
                        <div class="print-reference-label">Revision No.:</div>
                        <div class="print-reference-value">1</div>
                    </div>
                    <div class="print-reference-row">
                        <div class="print-reference-label">Date Effective:</div>
                        <div class="print-reference-value">April 22, 2025</div>
                    </div>
                </div>
            </div>

            <div class="print-meta-row">
                <div class="print-meta-cell">
                    <span class="print-meta-label">Office/Unit/Area:</span>
                    <span class="print-meta-value">${escapeHtml(meta.reconOffice || "")}</span>
                </div>
                <div class="print-meta-cell">
                    <span class="print-meta-label">Purpose:</span>
                    <span class="print-meta-value">${escapeHtml(meta.reconPurpose || "End-of-day inventory reconciliation")}</span>
                </div>
            </div>

            <table class="print-supply-table">
                <colgroup>
                    <col class="col-no">
                    <col class="col-item">
                    <col class="col-uom">
                    <col class="col-baseline">
                    <col class="col-requested">
                    <col class="col-requisition-remarks">
                    <col class="col-issued">
                    <col class="col-issuance-remarks">
                </colgroup>
                <thead>
                    <tr>
                        <th rowspan="2" class="col-num-header"></th>
                        <th colspan="5" class="section-heading-cell">REQUISITION</th>
                        <th colspan="2" class="section-heading-cell issuance-heading-cell">ISSUANCE<div class="issuance-note">(To be filled-out by CSR STAFF ONLY)</div></th>
                    </tr>
                    <tr>
                        <th>Item Name/Description</th>
                        <th>Unit<br><small>(Specify<br>Unit/Pack)</small></th>
                        <th>Par<br>Level<br><small>(No./Pcs)</small></th>
                        <th>Requested<br>Quantity</th>
                        <th>Remarks</th>
                        <th>Issued<br>Quantity</th>
                        <th>Remarks</th>
                    </tr>
                </thead>
                <tbody>${padded.map((row, index) => staticPrintRow(row, startNumber + index)).join("")}</tbody>
            </table>

            <div class="print-signatures">
                ${staticSignatureMarkup("Requested by", "requested", meta)}
                ${staticSignatureMarkup("Approved by", "approved", meta)}
                ${staticSignatureMarkup("Issued by", "issued", meta)}
                ${staticSignatureMarkup("Received by", "received", meta)}
            </div>

            <div class="print-footer">
                <span>“ISO tayo…serbisyong de kalidad at siguraDOH”</span>
                <span>Page ${pageIndex + 1} of ${pageCount}</span>
            </div>
        </section>
    `;
}

function preparePrintWorkspace() {
    const state = getReconciliationState();
    const meta = { ...getReconciliationMeta(), ...collectReconciliationMeta() };
    const pageCount = Math.max(1, Math.ceil(state.rows.length / PRINT_ROWS_PER_PAGE));
    const pages = [];
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
        const start = pageIndex * PRINT_ROWS_PER_PAGE;
        pages.push(printSheetMarkup(state.rows.slice(start, start + PRINT_ROWS_PER_PAGE), pageIndex, pageCount, state, meta));
    }
    const workspace = document.getElementById("printWorkspace");
    workspace.innerHTML = pages.join("");
    workspace.setAttribute("aria-hidden", "false");
}

function printReconciliation() {
    saveReconciliation(false);
    preparePrintWorkspace();
    document.body.classList.add("printing-reconciliation");
    setTimeout(() => window.print(), 120);
}

function printShiftReport(){
    const date=getWorkingDate(),usage=getDateUsage(date),shifts=activeView==="patientEntryView"?[selectedShift]:SHIFTS;
    const pages=shifts.map(shift=>{
        const grouped=new Map();
        Object.values(usage).forEach(record=>{
            normalizeShiftRows(record?.shifts?.[shift]).forEach(item=>{
                const quantity=numberValue(item.quantity);if(quantity<=0)return;
                const itemName=textValue(item.itemName),uom=textValue(item.uom);
                const key=`${itemName.toLowerCase()}|${uom.toLowerCase()}`;
                if(!grouped.has(key))grouped.set(key,{itemName,uom,quantity:0,patientKeys:new Set(),entryCount:0});
                const row=grouped.get(key);row.quantity+=quantity;row.entryCount+=1;
                row.patientKeys.add(textValue(record.hospitalNo)||textValue(record.patientName)||`entry-${row.entryCount}`);
            });
        });
        const rows=[...grouped.values()].sort((a,b)=>a.itemName.localeCompare(b.itemName));
        return `<section class="shift-print-sheet"><div class="shift-report-header"><img src="RIS_2.0_HOSPITAL_LOGO.jpg" alt="Hospital logo"><div><strong>LAS PIÑAS GENERAL HOSPITAL AND SATELLITE TRAUMA CENTER</strong><h1>MEDICAL SUPPLIES USED — ${shift} SHIFT</h1><p>${escapeHtml(formatDate(date))} · Consolidated total list of items used</p></div></div><table><thead><tr><th>No.</th><th>Supply Item</th><th>UOM</th><th>Total Quantity Used</th></tr></thead><tbody>${rows.length?rows.map((r,i)=>`<tr><td>${i+1}</td><td>${escapeHtml(r.itemName)}</td><td>${escapeHtml(r.uom)}</td><td>${formatNumber(r.quantity)}</td></tr>`).join(""):`<tr><td colspan="4" class="empty-state">No supplies recorded for this shift.</td></tr>`}</tbody><tfoot><tr><td colspan="3">TOTAL DISTINCT ITEMS USED</td><td>${rows.length}</td></tr></tfoot></table><div class="shift-report-signatures"><span>Prepared by: ____________________</span><span>Checked by: ____________________</span></div></section>`;
    });
    const workspace=document.getElementById("printWorkspace");workspace.innerHTML=pages.join("");workspace.setAttribute("aria-hidden","false");document.body.classList.add("printing-shift-report");setTimeout(()=>window.print(),120);
}

window.addEventListener("afterprint", () => {
    document.body.classList.remove("printing-reconciliation");
    document.body.classList.remove("printing-shift-report");
    document.getElementById("printWorkspace").setAttribute("aria-hidden", "true");
});

function initializeSupplySystem() {
    const workingDate = document.getElementById("workingDate");
    workingDate.value = localDateString();
    patientDirectory = normalizePatientList(parseStoredJson(SUPPLY_PATIENT_DIRECTORY_KEY, []));
    renderSupplyCatalog();
    renderSupplyPackageSelect();

    if (!patientDirectory.length) loadPatientsFromLocalRis();
    renderPatientDirectory();
    showView("dashboardView");

    if (!requestPatientsFromOpener() && !patientDirectory.length) {
        showSyncNotice("No patients are available yet. Open this module from the RIS main menu after saving patient medication orders.", true);
    }
}

initializeSupplySystem();
