import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { motion, AnimatePresence } from 'motion/react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface ITCompany {
  id: string;
  name: string;
  created_at: string;
}

interface ITSection {
  id: string;
  company_id: string;
  name: string;
  created_at: string;
}

interface ITEquipment {
  id: string;
  company_id: string;
  section_id: string;
  type: string;
  responsible: string;
  brand?: string;
  model?: string;
  serial?: string;
  status: string;
  hw_data?: any;
  sw_data?: any;
  net_data?: any;
  maintenance_history?: any[];
  created_at: string;
  description?: string;
}

const ITTools: React.FC<{ user: any }> = ({ user }) => {
  const [view, setView] = useState<'companies' | 'company_details' | 'form_pc' | 'form_component' | 'all_inventory'>('companies');
  const [companies, setCompanies] = useState<ITCompany[]>([]);
  const [sections, setSections] = useState<ITSection[]>([]);
  const [allSections, setAllSections] = useState<ITSection[]>([]);
  const [equipment, setEquipment] = useState<ITEquipment[]>([]);
  const [allEquipment, setAllEquipment] = useState<ITEquipment[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<ITCompany | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Shared Form States
  const [showAddCompanyModal, setShowAddCompanyModal] = useState(false);
  const [showAddSectionModal, setShowAddSectionModal] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newSectionName, setNewSectionName] = useState('');

  // Equipment Form State
  const [compType, setCompType] = useState('Impresora');
  const [selectedSection, setSelectedSection] = useState('');

  useEffect(() => {
    fetchCompanies();
  }, []);

  const fetchCompanies = async () => {
    setLoading(true);
    const { data } = await supabase.from('it_companies').select('*').order('created_at', { ascending: false });
    if (data) setCompanies(data);
    setLoading(false);
  };

  const fetchAllEquipment = async () => {
    setLoading(true);
    const { data: eq } = await supabase.from('it_equipment').select('*').order('created_at', { ascending: false });
    const { data: sc } = await supabase.from('it_sections').select('*');
    if (eq) setAllEquipment(eq);
    if (sc) setAllSections(sc);
    setLoading(false);
  };

  const fetchCompanyData = async (company: ITCompany) => {
    setLoading(true);
    const { data: secs } = await supabase.from('it_sections').select('*').eq('company_id', company.id);
    const { data: equ } = await supabase.from('it_equipment').select('*').eq('company_id', company.id);
    if (secs) setSections(secs);
    if (equ) setEquipment(equ);
    setLoading(false);
  };

  const handleCreateCompany = async () => {
    if (!newCompanyName) return;
    const { error } = await supabase.from('it_companies').insert([{ name: newCompanyName, owner_id: user.id }]);
    if (!error) {
      setNewCompanyName('');
      setShowAddCompanyModal(false);
      fetchCompanies();
    }
  };

  const handleCreateSection = async () => {
    if (!newSectionName || !selectedCompany) return;
    const { error } = await supabase.from('it_sections').insert([{ name: newSectionName, company_id: selectedCompany.id }]);
    if (!error) {
      setNewSectionName('');
      setShowAddSectionModal(false);
      fetchCompanyData(selectedCompany);
    }
  };

  const deleteEquipment = async (id: string) => {
    const { error } = await supabase.from('it_equipment').delete().eq('id', id);
    if (!error && selectedCompany) fetchCompanyData(selectedCompany);
  };

  const downloadPDF = async (equipId: string) => {
    const element = document.getElementById(`equip-card-${equipId}`);
    if (!element) return;
    
    // Temporarily apply white theme for PDF
    element.classList.add('pdf-rendering');
    const canvas = await html2canvas(element, { scale: 2 });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgProps = pdf.getImageProperties(imgData);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save(`equipo-${equipId}.pdf`);
    element.classList.remove('pdf-rendering');
  };

  const PCForm = () => {
    // Reset selectedSection when entering if not already set or invalid for company
    useEffect(() => {
      if (!selectedSection || !sections.find(s => s.id === selectedSection)) {
        // We can't easily reset here without causing more renders, but we should handle it
      }
    }, [sections]);

    const [formData, setFormData] = useState<any>({
      responsible: '',
      model: '',
      brand: '',
      serial: '',
      hw: {
        processor: { model: 'Intel Core i5', serial: '', cores: '4', status: 'Funcional', comments: '' },
        ram: [{ type: 'DDR4', capacity: '8GB', serial: '', status: 'Funcional', comments: '' }],
        disk: [{ type: 'SSD SATA', brand: 'Kingston', capacity: '240GB', serial: '', status: 'Funcional', comments: '' }],
        video: [{ type: 'Integrada', serial: '', status: 'Funcional', comments: '' }],
        sound: { brand: 'Realtek', model: 'High Definition Audio' },
        ports: [{ type: 'USB 3.0', quantity: '2', status: 'Funcional', comments: '' }],
        monitors: [{ model: '', serial: '', status: 'Funcional', comments: '' }],
        power_supply: { brand: '', serial: '', model: '', status: 'Funcional' },
        keyboard: { brand: '', model: '', status: 'Bueno', comments: '' },
        mouse: { brand: '', model: '', status: 'Bueno', comments: '' }
      },
      ups: { brand: 'APC', model: '', serial: '', status: 'Operativo', comments: '' },
      maintenance: [],
      sw: { os: 'Windows 10 Pro', arch: '64-bit' },
      net: { ip: '', type: 'DHCP/Dinámica', mask: '', gateway: '', dns: '', port: '' }
    });

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedSection) {
        alert("Selecciona o escribe un departamento");
        return;
      }

      let sectionId = selectedSection;
      const existingSection = sections.find(s => s.id === selectedSection || s.name === selectedSection);
      if (existingSection) {
        sectionId = existingSection.id;
      } else {
        const { data: newS, error: sErr } = await supabase.from('it_sections').insert([{ 
          name: selectedSection, 
          company_id: selectedCompany?.id 
        }]).select().single();
        if (!sErr && newS) sectionId = newS.id;
        else {
          alert("Error creando nueva sección");
          return;
        }
      }

      const { error } = await supabase.from('it_equipment').insert([{
        company_id: selectedCompany?.id,
        section_id: sectionId,
        type: 'PC',
        responsible: formData.responsible,
        brand: formData.brand,
        model: formData.model,
        serial: formData.serial,
        status: 'Funcional',
        hw_data: formData.hw,
        sw_data: formData.sw,
        net_data: formData.net,
        maintenance_history: formData.maintenance
      }]);
      if (!error) {
        setView('company_details');
        if (selectedCompany) fetchCompanyData(selectedCompany);
      } else {
        alert("Error guardando PC");
      }
    };

    return (
      <form onSubmit={handleSubmit} className="space-y-8 bg-white p-4 sm:p-8 rounded-3xl shadow-xl shadow-slate-100 max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-black text-slate-900 uppercase">Agregar Nueva PC</h2>
          <button type="button" onClick={() => setView('company_details')} className="text-slate-400 hover:text-slate-900 transition-all font-bold text-sm">Cerrar</button>
        </div>

        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b-2 border-blue-600 pb-1 w-fit">
            <span className="text-xl">🏢</span>
            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Datos de Empresa</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1 ml-1">Empresa</label>
              <input type="text" readOnly value={selectedCompany?.name} className="w-full bg-slate-50 border-none rounded-xl p-3 font-bold text-slate-600 cursor-not-allowed" />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1 ml-1">Sección/Departamento (Seleccione o Escriba)</label>
              <input 
                required
                list="sections-list"
                value={sections.find(s => s.id === selectedSection)?.name || selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                placeholder="Escriba o seleccione..."
                className="w-full bg-slate-50 border-none rounded-xl p-3 font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 transition-all"
              />
              <datalist id="sections-list">
                {sections.map(s => <option key={s.id} value={s.name} />)}
              </datalist>
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-400 mb-1 ml-1">Responsable del Equipo</label>
            <input 
              required
              type="text" 
              value={formData.responsible}
              onChange={(e) => setFormData({...formData, responsible: e.target.value})}
              placeholder="Nombre completo"
              className="w-full bg-white border border-slate-200 rounded-xl p-3 font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 transition-all" 
            />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b-2 border-blue-600 pb-1 w-fit">
            <span className="text-xl">💻</span>
            <h3 className="font-black text-slate-800 uppercase text-xs tracking-widest">Datos Generales PC</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1 ml-1">Marca</label>
              <input type="text" value={formData.brand} onChange={(e) => setFormData({...formData, brand: e.target.value})} className="w-full bg-slate-50 border-none rounded-xl p-3 font-bold" />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1 ml-1">Modelo</label>
              <input type="text" value={formData.model} onChange={(e) => setFormData({...formData, model: e.target.value})} className="w-full bg-slate-50 border-none rounded-xl p-3 font-bold" />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-400 mb-1 ml-1">Serial</label>
              <input type="text" value={formData.serial} onChange={(e) => setFormData({...formData, serial: e.target.value})} className="w-full bg-slate-50 border-none rounded-xl p-3 font-bold" />
            </div>
          </div>
        </section>

        {/* Procesador */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <h4 className="font-black text-slate-900 uppercase text-xs">🛠️ Procesador</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <select value={formData.hw.processor.model} onChange={e => setFormData({...formData, hw: {...formData.hw, processor: {...formData.hw.processor, model: e.target.value}}})} className="p-2 rounded-xl font-bold text-xs">
              {['Intel Core i3', 'Intel Core i5', 'Intel Core i7', 'Intel Core i9', 'Xeon', 'AMD Ryzen 3', 'AMD Ryzen 5', 'AMD Ryzen 7', 'AMD Ryzen 9', 'Threadripper'].map(opt => <option key={opt}>{opt}</option>)}
            </select>
            <input placeholder="Serial" value={formData.hw.processor.serial} onChange={e => setFormData({...formData, hw: {...formData.hw, processor: {...formData.hw.processor, serial: e.target.value}}})} className="p-2 rounded-xl font-bold text-xs" />
            <select value={formData.hw.processor.cores} onChange={e => setFormData({...formData, hw: {...formData.hw, processor: {...formData.hw.processor, cores: e.target.value}}})} className="p-2 rounded-xl font-bold text-xs">
              {['2', '4', '6', '8', '10', '12', '16', '24', '32', '+'].map(opt => <option key={opt}>{opt}</option>)}
            </select>
            <select value={formData.hw.processor.status} onChange={e => setFormData({...formData, hw: {...formData.hw, processor: {...formData.hw.processor, status: e.target.value}}})} className="p-2 rounded-xl font-bold text-xs">
              {['Nuevo', 'Funcional', 'Dañado', 'Obsoleto'].map(opt => <option key={opt}>{opt}</option>)}
            </select>
          </div>
        </section>

        {/* RAM */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-slate-900 uppercase text-xs">💾 Memoria RAM</h4>
            <button type="button" onClick={() => setFormData({...formData, hw: {...formData.hw, ram: [...formData.hw.ram, { type: 'DDR4', capacity: '8GB', serial: '', status: 'Funcional', comments: '' }]}})} className="text-[10px] font-black text-blue-600 uppercase">+ Agregar RAM</button>
          </div>
          {formData.hw.ram.map((r: any, idx: number) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-4 pb-2 border-b border-slate-200 last:border-0">
               <select value={r.type} onChange={e => { const n = [...formData.hw.ram]; n[idx].type = e.target.value; setFormData({...formData, hw: {...formData.hw, ram: n}})}} className="p-2 rounded-xl font-bold text-xs">
                {['DDR3', 'DDR4', 'DDR5'].map(o => <option key={o}>{o}</option>)}
               </select>
               <select value={r.capacity} onChange={e => { const n = [...formData.hw.ram]; n[idx].capacity = e.target.value; setFormData({...formData, hw: {...formData.hw, ram: n}})}} className="p-2 rounded-xl font-bold text-xs">
                {['4GB', '8GB', '16GB', '32GB', '64GB', '+'].map(o => <option key={o}>{o}</option>)}
               </select>
               <input placeholder="Serial" value={r.serial} onChange={e => { const n = [...formData.hw.ram]; n[idx].serial = e.target.value; setFormData({...formData, hw: {...formData.hw, ram: n}})}} className="p-2 rounded-xl font-bold text-xs" />
               <select value={r.status} onChange={e => { const n = [...formData.hw.ram]; n[idx].status = e.target.value; setFormData({...formData, hw: {...formData.hw, ram: n}})}} className="p-2 rounded-xl font-bold text-xs">
                {['Nuevo', 'Funcional', 'Dañado'].map(o => <option key={o}>{o}</option>)}
               </select>
            </div>
          ))}
        </section>

        {/* Almacenamiento */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-slate-900 uppercase text-xs">💽 Disco Duro</h4>
            <button type="button" onClick={() => setFormData({...formData, hw: {...formData.hw, disk: [...formData.hw.disk, { type: 'SSD SATA', brand: 'Kingston', capacity: '240GB', serial: '', status: 'Funcional', comments: '' }]}})} className="text-[10px] font-black text-blue-600 uppercase">+ Agregar Disco</button>
          </div>
          {formData.hw.disk.map((d: any, idx: number) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-6 gap-2 pb-2 border-b border-slate-200 last:border-0 items-end">
               <div className="col-span-1">
                 <label className="text-[8px] font-black uppercase text-slate-400">Tipo</label>
                 <select value={d.type} onChange={e => { const n = [...formData.hw.disk]; n[idx].type = e.target.value; setFormData({...formData, hw: {...formData.hw, disk: n}})}} className="w-full p-2 rounded-xl font-bold text-xs">
                  {['SSD SATA', 'SSD M.2 NVMe', 'HDD SATA', 'HDD SAS', 'Híbrido'].map(o => <option key={o}>{o}</option>)}
                 </select>
               </div>
               <div className="col-span-1">
                 <label className="text-[8px] font-black uppercase text-slate-400">Marca</label>
                 <select value={d.brand} onChange={e => { const n = [...formData.hw.disk]; n[idx].brand = e.target.value; setFormData({...formData, hw: {...formData.hw, disk: n}})}} className="w-full p-2 rounded-xl font-bold text-xs">
                  {['Western Digital', 'Seagate', 'Samsung', 'Kingston', 'Crucial', 'Toshiba', 'ADATA'].map(o => <option key={o}>{o}</option>)}
                 </select>
               </div>
               <div className="col-span-1">
                 <label className="text-[8px] font-black uppercase text-slate-400">Capacidad</label>
                 <select value={d.capacity} onChange={e => { const n = [...formData.hw.disk]; n[idx].capacity = e.target.value; setFormData({...formData, hw: {...formData.hw, disk: n}})}} className="w-full p-2 rounded-xl font-bold text-xs">
                  {['120GB', '240GB', '480GB', '500GB', '1TB', '2TB', '+'].map(o => <option key={o}>{o}</option>)}
                 </select>
               </div>
               <div className="col-span-1">
                 <label className="text-[8px] font-black uppercase text-slate-400">Serial</label>
                 <input placeholder="Serial" value={d.serial} onChange={e => { const n = [...formData.hw.disk]; n[idx].serial = e.target.value; setFormData({...formData, hw: {...formData.hw, disk: n}})}} className="w-full p-2 rounded-xl font-bold text-xs" />
               </div>
               <div className="col-span-1">
                 <label className="text-[8px] font-black uppercase text-slate-400">Estado</label>
                 <select value={d.status} onChange={e => { const n = [...formData.hw.disk]; n[idx].status = e.target.value; setFormData({...formData, hw: {...formData.hw, disk: n}})}} className="w-full p-2 rounded-xl font-bold text-xs">
                  {['Bueno', 'Funcional', 'Alerta', 'Falla'].map(o => <option key={o}>{o}</option>)}
                 </select>
               </div>
               <button type="button" onClick={() => { const n = formData.hw.disk.filter((_:any, i:any) => i !== idx); setFormData({...formData, hw: {...formData.hw, disk: n}})}} className="p-2 text-red-500 font-bold">✕</button>
            </div>
          ))}
        </section>

        {/* Tarjeta de Video */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-slate-900 uppercase text-xs">🎮 Tarjeta de Video</h4>
            <button type="button" onClick={() => setFormData({...formData, hw: {...formData.hw, video: [...formData.hw.video, { type: 'Dedicada - NVIDIA', serial: '', status: 'Funcional', comments: '' }]}})} className="text-[10px] font-black text-blue-600 uppercase">+ Agregar Video</button>
          </div>
          {formData.hw.video.map((v: any, idx: number) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div>
                <label className="text-[8px] font-black uppercase text-slate-400">Tipo</label>
                <select value={v.type} onChange={e => { const n = [...formData.hw.video]; n[idx].type = e.target.value; setFormData({...formData, hw: {...formData.hw, video: n}})}} className="w-full p-2 rounded-xl font-bold text-xs">
                  {['Integrada', 'Dedicada - NVIDIA', 'Dedicada - AMD'].map(o => <option key={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[8px] font-black uppercase text-slate-400">Serial</label>
                <input placeholder="Serial" value={v.serial} onChange={e => { const n = [...formData.hw.video]; n[idx].serial = e.target.value; setFormData({...formData, hw: {...formData.hw, video: n}})}} className="w-full p-2 rounded-xl font-bold text-xs" />
              </div>
              <div>
                <label className="text-[8px] font-black uppercase text-slate-400">Estado</label>
                <select value={v.status} onChange={e => { const n = [...formData.hw.video]; n[idx].status = e.target.value; setFormData({...formData, hw: {...formData.hw, video: n}})}} className="w-full p-2 rounded-xl font-bold text-xs">
                  {['Funcional', 'Dañada'].map(o => <option key={o}>{o}</option>)}
                </select>
              </div>
              <button type="button" onClick={() => { const n = formData.hw.video.filter((_:any, i:any) => i !== idx); setFormData({...formData, hw: {...formData.hw, video: n}})}} className="p-2 text-red-500 font-bold w-fit">✕</button>
            </div>
          ))}
        </section>

        {/* Puertos */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-slate-900 uppercase text-xs">🔌 Puertos</h4>
            <button type="button" onClick={() => setFormData({...formData, hw: {...formData.hw, ports: [...formData.hw.ports, { type: 'USB 3.0', quantity: '1', status: 'Funcional', comments: '' }]}})} className="text-[10px] font-black text-blue-600 uppercase">+ Agregar Puerto</button>
          </div>
          {formData.hw.ports.map((p: any, idx: number) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <select value={p.type} onChange={e => { const n = [...formData.hw.ports]; n[idx].type = e.target.value; setFormData({...formData, hw: {...formData.hw, ports: n}})}} className="p-2 rounded-xl font-bold text-xs">
                {['USB 2.0', 'USB 3.0', 'USB-C', 'HDMI', 'DisplayPort', 'Ethernet/RJ45', 'Jack 3.5mm'].map(o => <option key={o}>{o}</option>)}
              </select>
              <input type="number" placeholder="Cant." value={p.quantity} onChange={e => { const n = [...formData.hw.ports]; n[idx].quantity = e.target.value; setFormData({...formData, hw: {...formData.hw, ports: n}})}} className="p-2 rounded-xl font-bold text-xs" />
              <select value={p.status} onChange={e => { const n = [...formData.hw.ports]; n[idx].status = e.target.value; setFormData({...formData, hw: {...formData.hw, ports: n}})}} className="p-2 rounded-xl font-bold text-xs">
                {['Funcional', 'Dañado', 'Sucio'].map(o => <option key={o}>{o}</option>)}
              </select>
              <button type="button" onClick={() => { const n = formData.hw.ports.filter((_:any, i:any) => i !== idx); setFormData({...formData, hw: {...formData.hw, ports: n}})}} className="p-2 text-red-500 font-bold w-fit">✕</button>
            </div>
          ))}
        </section>

        {/* Monitores */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-slate-900 uppercase text-xs">🖥️ Monitor</h4>
            <button type="button" onClick={() => setFormData({...formData, hw: {...formData.hw, monitors: [...formData.hw.monitors, { model: '', serial: '', status: 'Funcional', comments: '' }]}})} className="text-[10px] font-black text-blue-600 uppercase">+ Agregar Monitor</button>
          </div>
          {formData.hw.monitors.map((m: any, idx: number) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <input placeholder="Modelo" value={m.model} onChange={e => { const n = [...formData.hw.monitors]; n[idx].model = e.target.value; setFormData({...formData, hw: {...formData.hw, monitors: n}})}} className="p-2 rounded-xl font-bold text-xs" />
              <input placeholder="Serial" value={m.serial} onChange={e => { const n = [...formData.hw.monitors]; n[idx].serial = e.target.value; setFormData({...formData, hw: {...formData.hw, monitors: n}})}} className="p-2 rounded-xl font-bold text-xs" />
              <select value={m.status} onChange={e => { const n = [...formData.hw.monitors]; n[idx].status = e.target.value; setFormData({...formData, hw: {...formData.hw, monitors: n}})}} className="p-2 rounded-xl font-bold text-xs">
                {['Funcional', 'Dañado', 'Píxeles muertos'].map(o => <option key={o}>{o}</option>)}
              </select>
              <button type="button" onClick={() => { const n = formData.hw.monitors.filter((_:any, i:any) => i !== idx); setFormData({...formData, hw: {...formData.hw, monitors: n}})}} className="p-2 text-red-500 font-bold w-fit">✕</button>
            </div>
          ))}
        </section>

        {/* UPS */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <h4 className="font-black text-slate-900 uppercase text-xs">🔋 UPS Asignado</h4>
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 mb-2">
              <label className="text-[10px] font-black uppercase text-slate-400">Seleccionar UPS existente</label>
              <select 
                onChange={(e) => {
                  const selectedU = equipment.find(eq => eq.id === e.target.value);
                  if (selectedU) {
                    setFormData({...formData, ups: { brand: selectedU.brand, model: selectedU.model, serial: selectedU.serial, status: selectedU.status, comments: selectedU.description }});
                  }
                }}
                className="p-2 rounded-xl font-bold text-xs bg-white border border-slate-200"
              >
                <option value="">-- Buscar UPS en inventario --</option>
                {equipment.filter(e => e.type === 'UPS').map(u => (
                  <option key={u.id} value={u.id}>{u.brand} {u.model} ({u.serial})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <select value={formData.ups.brand} onChange={e => setFormData({...formData, ups: {...formData.ups, brand: e.target.value}})} className="p-2 rounded-xl font-bold text-xs">
                {['APC', 'Tripp Lite', 'CyberPower', 'Forza', '+'].map(o => <option key={o}>{o}</option>)}
              </select>
              <input placeholder="Modelo" value={formData.ups.model} onChange={e => setFormData({...formData, ups: {...formData.ups, model: e.target.value}})} className="p-2 rounded-xl font-bold text-xs" />
              <input placeholder="Serie" value={formData.ups.serial} onChange={e => setFormData({...formData, ups: {...formData.ups, serial: e.target.value}})} className="p-2 rounded-xl font-bold text-xs" />
              <select value={formData.ups.status} onChange={e => setFormData({...formData, ups: {...formData.ups, status: e.target.value}})} className="p-2 rounded-xl font-bold text-xs">
                {['Operativo', 'Batería agotada', 'Dañado'].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
          </div>
        </section>

        {/* Mantenimiento */}
        <section className="p-4 bg-slate-50 rounded-2xl space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-black text-slate-900 uppercase text-xs">📅 Historial de Mantenimientos</h4>
            <button type="button" onClick={() => setFormData({...formData, maintenance: [...formData.maintenance, { type: 'Preventivo', date: new Date().toISOString() }]})} className="text-[10px] font-black text-blue-600 uppercase">+ Agregar Mantenimiento</button>
          </div>
          {formData.maintenance.map((m: any, idx: number) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <select value={m.type} onChange={e => { const n = [...formData.maintenance]; n[idx].type = e.target.value; setFormData({...formData, maintenance: n})}} className="p-2 rounded-xl font-bold text-xs">
                {['Preventivo', 'Correctivo', 'Evolutivo'].map(o => <option key={o}>{o}</option>)}
              </select>
              <input type="datetime-local" value={m.date.split('.')[0]} onChange={e => { const n = [...formData.maintenance]; n[idx].date = e.target.value; setFormData({...formData, maintenance: n})}} className="p-2 rounded-xl font-bold text-xs" />
              <button type="button" onClick={() => { const n = formData.maintenance.filter((_:any, i:any) => i !== idx); setFormData({...formData, maintenance: n})}} className="p-2 text-red-500 font-bold w-fit">✕</button>
            </div>
          ))}
        </section>

        {/* Software y Red */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
           <section className="p-6 bg-slate-50 rounded-3xl space-y-4">
              <h4 className="font-black text-slate-900 uppercase text-xs">💿 Software</h4>
              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">Sistema Operativo</label>
                  <select value={formData.sw.os} onChange={e => setFormData({...formData, sw: {...formData.sw, os: e.target.value}})} className="w-full p-2 rounded-xl font-bold text-xs mt-1">
                    {['Windows 10 Pro', 'Windows 11 Pro', 'Windows 10 Home', 'Linux Ubuntu', 'Linux Debian', 'macOS'].map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">Arquitectura</label>
                  <select value={formData.sw.arch} onChange={e => setFormData({...formData, sw: {...formData.sw, arch: e.target.value}})} className="w-full p-2 rounded-xl font-bold text-xs mt-1">
                    {['64-bit', '32-bit'].map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
              </div>
           </section>

           <section className="p-6 bg-slate-50 rounded-3xl space-y-4">
              <h4 className="font-black text-slate-900 uppercase text-xs">🌐 Configuración de Red</h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">IP</label>
                  <input value={formData.net.ip} onChange={e => setFormData({...formData, net: {...formData.net, ip: e.target.value}})} className="w-full p-2 rounded-xl font-bold text-xs mt-1" />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">Tipo</label>
                  <select value={formData.net.type} onChange={e => setFormData({...formData, net: {...formData.net, type: e.target.value}})} className="w-full p-2 rounded-xl font-bold text-xs mt-1">
                    {['DHCP/Dinámica', 'Estática'].map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
                <input placeholder="Máscara" value={formData.net.mask} onChange={e => setFormData({...formData, net: {...formData.net, mask: e.target.value}})} className="w-full p-2 rounded-xl font-bold text-xs mt-1" />
                <input placeholder="Puerta Enlace" value={formData.net.gateway} onChange={e => setFormData({...formData, net: {...formData.net, gateway: e.target.value}})} className="w-full p-2 rounded-xl font-bold text-xs mt-1" />
              </div>
           </section>
        </div>

        <button 
          type="submit" 
          className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-[0.2em] shadow-xl shadow-blue-100 hover:scale-[1.02] active:scale-[0.98] transition-all"
        >
          Guardar PC Completa
        </button>
      </form>
    );
  };

  const ComponentForm = () => {
    const [formData, setFormData] = useState<any>({
      responsible: '',
      brand: '',
      model: '',
      serial: '',
      type_printing: '',
      connectivity: '',
      page_counter: '',
      capacity: '',
      status: 'Operativa',
      description: '',
      length: '',
      assigned_to: ''
    });

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedSection) {
        alert("Selecciona o escribe un departamento");
        return;
      }

      let sectionId = selectedSection;
      const existingSection = sections.find(s => s.id === selectedSection || s.name === selectedSection);
      if (existingSection) {
        sectionId = existingSection.id;
      } else {
        const { data: newS, error: sErr } = await supabase.from('it_sections').insert([{ 
          name: selectedSection, 
          company_id: selectedCompany?.id 
        }]).select().single();
        if (!sErr && newS) sectionId = newS.id;
        else {
          alert("Error creando nueva sección");
          return;
        }
      }

      const { error } = await supabase.from('it_equipment').insert([{
        company_id: selectedCompany?.id,
        section_id: sectionId,
        type: compType,
        responsible: formData.responsible,
        brand: formData.brand,
        model: formData.model,
        serial: formData.serial,
        status: formData.status,
        hw_data: {
          type_printing: formData.type_printing,
          connectivity: formData.connectivity,
          page_counter: formData.page_counter,
          capacity: formData.capacity,
          length: formData.length,
          assigned_to: formData.assigned_to
        },
        description: formData.description
      }]);
      if (!error) {
        setView('company_details');
        if (selectedCompany) fetchCompanyData(selectedCompany);
      }
    };

    return (
      <form onSubmit={handleSubmit} className="space-y-6 bg-white p-8 rounded-3xl shadow-xl max-w-2xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-xl font-black text-slate-900 uppercase">Agregar {compType}</h2>
          <button type="button" onClick={() => setView('company_details')} className="text-slate-400">Cerrar</button>
        </div>

        <div className="space-y-1">
          <label className="block text-[10px] font-black uppercase text-slate-400 ml-1">Sección/Departamento (Seleccione o Escriba)</label>
          <input 
            required
            list="comp-sections-list"
            value={sections.find(s => s.id === selectedSection)?.name || selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            placeholder="Escriba o seleccione..."
            className="w-full bg-slate-50 border-none rounded-xl p-4 font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 transition-all"
          />
          <datalist id="comp-sections-list">
            {sections.map(s => <option key={s.id} value={s.name} />)}
          </datalist>
        </div>

        <input placeholder="Responsable" required value={formData.responsible} onChange={e => setFormData({...formData, responsible: e.target.value})} className="w-full border p-4 rounded-xl font-bold" />
        <div className="grid grid-cols-2 gap-4">
          <input placeholder="Marca" value={formData.brand} onChange={e => setFormData({...formData, brand: e.target.value})} className="border p-4 rounded-xl font-bold" />
          <input placeholder="Modelo" value={formData.model} onChange={e => setFormData({...formData, model: e.target.value})} className="border p-4 rounded-xl font-bold" />
        </div>
        <input placeholder="Serial" value={formData.serial} onChange={e => setFormData({...formData, serial: e.target.value})} className="w-full border p-4 rounded-xl font-bold" />

        {compType === 'Impresora' && (
          <div className="grid grid-cols-2 gap-4">
            <select value={formData.type_printing} onChange={e => setFormData({...formData, type_printing: e.target.value})} className="border p-4 rounded-xl font-bold">
              <option value="">Tipo Impresión</option>
              {['Inyección de tinta', 'Láser', 'Térmica'].map(o => <option key={o}>{o}</option>)}
            </select>
            <input placeholder="Conectividad (USB, Wi-Fi)" value={formData.connectivity} onChange={e => setFormData({...formData, connectivity: e.target.value})} className="border p-4 rounded-xl font-bold" />
          </div>
        )}

        {compType === 'UPS' && (
          <div className="grid grid-cols-2 gap-4">
            <input placeholder="Capacidad (VA/Watts)" value={formData.capacity} onChange={e => setFormData({...formData, capacity: e.target.value})} className="border p-4 rounded-xl font-bold" />
            <select value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})} className="border p-4 rounded-xl font-bold">
              {['Operativa', 'Nueva', 'Requiere cambio'].map(o => <option key={o}>{o}</option>)}
            </select>
          </div>
        )}

        {compType === 'Cable/Adaptador' && (
          <div className="grid grid-cols-2 gap-4">
            <input placeholder="Longitud (metros)" value={formData.length} onChange={e => setFormData({...formData, length: e.target.value})} className="border p-4 rounded-xl font-bold" />
            <input placeholder="Asignado a (Puesto)" value={formData.assigned_to} onChange={e => setFormData({...formData, assigned_to: e.target.value})} className="border p-4 rounded-xl font-bold" />
          </div>
        )}

        <textarea placeholder="Observaciones" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full border p-4 rounded-xl font-bold h-32" />

        <button className="w-full bg-blue-600 text-white p-4 rounded-xl font-bold uppercase">Guardar Componente</button>
      </form>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tighter">Herramientas TI</h1>
            <p className="text-slate-400 font-bold text-sm">Gestión de inventario informático y activos de red</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            {view === 'companies' && (
              <>
                <button 
                  onClick={() => { setView('all_inventory'); fetchAllEquipment(); }}
                  className="bg-slate-900 text-white px-6 py-3 rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl flex items-center gap-2"
                >
                  <span>📋</span> Inventario Global
                </button>
                <button 
                  onClick={() => setShowAddCompanyModal(true)}
                  className="bg-blue-600 text-white px-6 py-3 rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl shadow-blue-100 flex items-center gap-2"
                >
                  <span>➕</span> Empresa
                </button>
              </>
            )}
            {view === 'all_inventory' && (
               <button onClick={() => setView('companies')} className="bg-slate-200 px-4 py-2 rounded-xl text-xs font-black uppercase">Volver a Empresas</button>
            )}
          </div>
        </header>

        {loading && (
          <div className="flex flex-col items-center justify-center p-20 gap-4">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-500 font-bold animate-pulse uppercase text-xs tracking-widest">Sincronizando Inventario...</p>
          </div>
        )}

        {view === 'companies' && !loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {companies.map(company => (
              <motion.div 
                layoutId={company.id}
                key={company.id} 
                onClick={() => { setSelectedCompany(company); setSelectedSection(''); setView('company_details'); fetchCompanyData(company); }}
                className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-slate-100 hover:shadow-2xl hover:scale-[1.02] transition-all cursor-pointer group relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full translate-x-16 -translate-y-16 group-hover:scale-110 transition-transform duration-500"></div>
                <div className="relative z-10">
                  <div className="w-16 h-16 bg-blue-100 rounded-3xl flex items-center justify-center text-3xl mb-6 group-hover:rotate-12 transition-transform">🏢</div>
                  <h3 className="text-xl font-black text-slate-800 uppercase mb-2">{company.name}</h3>
                  <div className="flex items-center gap-2 text-slate-400 font-bold text-[10px] tracking-widest uppercase">
                    <span>Gestionar Equipos</span>
                    <span className="group-hover:translate-x-2 transition-transform">→</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {view === 'all_inventory' && !loading && (
          <div className="bg-white rounded-[2.5rem] shadow-xl overflow-hidden border border-slate-100">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center">
               <h3 className="text-xl font-black text-slate-900 uppercase">Inventario Consolidado</h3>
               <span className="bg-blue-50 text-blue-600 px-4 py-1 rounded-full text-xs font-black uppercase">{allEquipment.length} Total</span>
            </div>
            <div className="overflow-x-auto">
               <table className="w-full text-left">
                 <thead>
                   <tr className="bg-slate-50 text-[10px] font-black uppercase text-slate-400 tracking-widest">
                     <th className="px-8 py-4">Equipo</th>
                     <th className="px-8 py-4">Tipo</th>
                     <th className="px-8 py-4">Depto./Sección</th>
                     <th className="px-8 py-4">Responsable</th>
                     <th className="px-8 py-4">Serial</th>
                     <th className="px-8 py-4">Estado</th>
                     <th className="px-8 py-4">Acciones</th>
                   </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-50">
                   {allEquipment.map(item => (
                     <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                       <td className="px-8 py-4 font-bold text-slate-700">{item.brand} {item.model}</td>
                       <td className="px-8 py-4">
                         <span className="text-[10px] font-black uppercase text-blue-600 px-2 py-0.5 bg-blue-50 rounded-full">{item.type}</span>
                       </td>
                       <td className="px-8 py-4 font-bold text-slate-500 text-[10px] uppercase">
                         {allSections.find(s => s.id === item.section_id)?.name || 'N/A'}
                       </td>
                       <td className="px-8 py-4 font-bold text-slate-500 text-xs">{item.responsible}</td>
                       <td className="px-8 py-4 font-mono text-[10px] text-slate-400">{item.serial || 'N/A'}</td>
                       <td className="px-8 py-4">
                         <span className={`text-[10px] font-black uppercase ${item.status.includes('Funcional') || item.status.includes('Operativo') ? 'text-green-500' : 'text-red-500'}`}>{item.status}</span>
                       </td>
                       <td className="px-8 py-4 flex gap-2">
                          <button onClick={() => downloadPDF(item.id)} className="p-2 hover:bg-white rounded-lg transition-all" title="Descargar PDF">📄</button>
                          <button onClick={() => deleteEquipment(item.id)} className="p-2 hover:bg-white rounded-lg transition-all text-red-500" title="Eliminar">✕</button>
                       </td>
                     </tr>
                   ))}
                   {allEquipment.length === 0 && (
                     <tr>
                       <td colSpan={6} className="px-8 py-20 text-center text-slate-400 font-bold uppercase text-xs tracking-widest">No hay datos para mostrar</td>
                     </tr>
                   )}
                 </tbody>
               </table>
            </div>
          </div>
        )}

        {view === 'company_details' && !loading && (
          <div className="space-y-12">
             <div className="bg-slate-900 text-white p-8 rounded-[3rem] shadow-2xl relative overflow-hidden">
                <div className="absolute -bottom-8 -right-8 w-64 h-64 bg-blue-600/20 rounded-full blur-3xl"></div>
                <h2 className="text-3xl font-black uppercase mb-1">{selectedCompany?.name}</h2>
                <p className="text-blue-400 font-bold text-xs uppercase tracking-widest">Dashboard de Activos Tecnológicos</p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
                   <div className="bg-white/10 backdrop-blur-md rounded-3xl p-6 border border-white/10">
                     <p className="text-[10px] font-black uppercase text-blue-300 mb-1">Total Equipos</p>
                     <p className="text-3xl font-black">{equipment.length}</p>
                   </div>
                   <div className="bg-white/10 backdrop-blur-md rounded-3xl p-6 border border-white/10">
                     <p className="text-[10px] font-black uppercase text-blue-300 mb-1">Departamentos</p>
                     <p className="text-3xl font-black">{sections.length}</p>
                   </div>
                   <button 
                     onClick={() => setView('form_pc')}
                     className="bg-blue-600 rounded-3xl p-6 hover:bg-blue-700 transition-all text-left group"
                   >
                     <p className="text-[10px] font-black uppercase text-white/60 mb-1">Acción Rápida</p>
                     <p className="text-xl font-black uppercase">Agregar PC 💻</p>
                   </button>
                   <select 
                     onChange={(e) => { 
                       if(e.target.value) { 
                         setCompType(e.target.value); 
                         setView('form_component'); 
                       }
                     }} 
                     className="bg-white text-slate-900 rounded-3xl p-6 font-black uppercase text-sm appearance-none cursor-pointer"
                   >
                     <option value="">➕ Otro Equipo</option>
                     {['Impresora', 'UPS', 'Periférico', 'Cable/Adaptador', 'Otros'].map(o => <option key={o} value={o}>{o}</option>)}
                   </select>
                </div>
             </div>

             <div className="space-y-6">
                <h3 className="text-xl font-black text-slate-900 uppercase px-2">Inventario Registrado</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                   {equipment.map(item => (
                     <motion.div 
                       id={`equip-card-${item.id}`}
                       key={item.id} 
                       className="bg-white p-6 rounded-[2rem] shadow-xl shadow-slate-100 flex flex-col justify-between border-2 border-transparent hover:border-blue-600 transition-all group"
                     >
                        <div>
                          <div className="flex justify-between items-start mb-4">
                            <span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-100">
                              {item.type}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              {new Date(item.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <h4 className="text-lg font-black text-slate-900 uppercase line-clamp-1">{item.brand} {item.model || item.type}</h4>
                          <p className="text-slate-400 font-bold text-xs uppercase tracking-tight mb-4">S/N: {item.serial || 'N/A'}</p>
                          
                          <div className="space-y-2 mb-6">
                             <div className="flex items-center gap-2">
                               <span className="text-sm">👤</span>
                               <span className="text-xs font-bold text-slate-600 truncate">{item.responsible}</span>
                             </div>
                             <div className="flex items-center gap-2">
                               <span className="text-sm">📍</span>
                               <span className="text-xs font-bold text-slate-600 truncate">
                                 {sections.find(s => s.id === item.section_id)?.name || 'Sin asignar'}
                               </span>
                             </div>
                             <div className="flex items-center gap-2">
                               <span className="text-sm">⚡</span>
                               <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                 item.status.toLowerCase().includes('funcional') || item.status.toLowerCase().includes('operativa') 
                                 ? 'bg-green-50 text-green-600' 
                                 : 'bg-red-50 text-red-600'
                               }`}>
                                 {item.status}
                               </span>
                             </div>
                          </div>
                        </div>

                        <div className="flex gap-2 border-t border-slate-50 pt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                           <button onClick={() => downloadPDF(item.id)} className="flex-1 bg-slate-900 text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition">PDF</button>
                           <button className="flex-1 bg-blue-50 text-blue-600 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-100 transition">Editar</button>
                           <button onClick={() => deleteEquipment(item.id)} className="w-12 bg-red-50 font-bold text-red-600 rounded-xl hover:bg-red-600 hover:text-white transition-all">✕</button>
                        </div>
                     </motion.div>
                   ))}
                   {equipment.length === 0 && (
                     <div className="col-span-full py-20 bg-white rounded-[3rem] border-4 border-dashed border-slate-100 flex flex-col items-center justify-center gap-4">
                        <span className="text-6xl">📦</span>
                        <p className="text-slate-400 font-bold uppercase text-xs tracking-widest">No hay equipos registrados aún</p>
                     </div>
                   )}
                </div>
             </div>
          </div>
        )}

        {view === 'form_pc' && PCForm()}
        {view === 'form_component' && ComponentForm()}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showAddCompanyModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl"
            >
              <h2 className="text-2xl font-black text-slate-900 uppercase mb-2">Nueva Empresa</h2>
              <p className="text-slate-400 font-semibold text-sm mb-6 uppercase tracking-tight">Registro de entidad organizativa</p>
              <input 
                autoFocus
                type="text" 
                placeholder="Nombre de la empresa"
                value={newCompanyName}
                onChange={(e) => setNewCompanyName(e.target.value)}
                className="w-full bg-slate-50 border-none rounded-2xl p-4 font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 transition-all mb-6"
              />
              <div className="flex gap-4">
                <button 
                  onClick={() => setShowAddCompanyModal(false)}
                  className="flex-1 py-4 font-black uppercase text-xs tracking-widest text-slate-400 hover:text-slate-900 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleCreateCompany}
                  className="flex-1 bg-blue-600 text-white rounded-2xl py-4 font-black uppercase text-xs tracking-widest shadow-xl shadow-blue-100 hover:bg-blue-700 transition-all"
                >
                  Crear
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {showAddSectionModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl"
            >
              <h2 className="text-2xl font-black text-slate-900 uppercase mb-2">Nuevo Departamento</h2>
              <p className="text-slate-400 font-semibold text-sm mb-6 uppercase tracking-tight">En {selectedCompany?.name}</p>
              <input 
                autoFocus
                type="text" 
                placeholder="Nombre de la sección"
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                className="w-full bg-slate-50 border-none rounded-2xl p-4 font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 transition-all mb-6"
              />
              <div className="flex gap-4">
                <button 
                  onClick={() => setShowAddSectionModal(false)}
                  className="flex-1 py-4 font-black uppercase text-xs tracking-widest text-slate-400 hover:text-slate-900 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleCreateSection}
                  className="flex-1 bg-blue-600 text-white rounded-2xl py-4 font-black uppercase text-xs tracking-widest shadow-xl shadow-blue-100 hover:bg-blue-700 transition-all"
                >
                  Crear
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .pdf-rendering { padding: 20mm !important; background: white !important; }
      `}</style>
    </div>
  );
};

export default ITTools;
