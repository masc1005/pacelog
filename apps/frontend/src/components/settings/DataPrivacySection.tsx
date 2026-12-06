import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { ExportDataModal } from './ExportDataModal';
import { ImportBackupModal } from './ImportBackupModal';
import { DeleteLocalDataModal } from './DeleteLocalDataModal';
import { DeleteAccountModal } from './DeleteAccountModal';
import { Download, UploadCloud, HardDrive, Trash2 } from 'lucide-react';

export const DataPrivacySection: React.FC = () => {
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showClearLocalModal, setShowClearLocalModal] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-sans text-lg font-bold text-[#F1F5F9] ">
          Dados, Privacidade e Backup
        </h2>
        <p className="font-mono text-xs text-[#94A3B8] mt-0.5">
          Controle total sobre a exportação, importação e ciclo de vida de suas informações.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Exportar Dados */}
        <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center text-[#38BDF8]">
              <Download className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm font-bold text-[#F1F5F9] ">
                Exportar Dados e Sessões
              </span>
              <span className="text-xs text-[#94A3B8]">
                Baixe CSV para planilhas ou backup completo em JSON.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="w-full py-2 px-3 bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.06] text-[#38BDF8] font-mono text-xs uppercase font-bold tracking-wider rounded-lg transition-colors"
          >
            Exportar Dados
          </button>
        </Card>

        {/* Importar / Restaurar Backup */}
        <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#C8FF47]/15 border border-[#C8FF47]/30 flex items-center justify-center text-[#C8FF47]">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm font-bold text-[#F1F5F9] ">
                Restaurar Backup
              </span>
              <span className="text-xs text-[#94A3B8]">
                Restaure arquivos de backup com mesclagem inteligente.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="w-full py-2 px-3 bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.06] text-[#C8FF47] font-mono text-xs uppercase font-bold tracking-wider rounded-lg transition-colors"
          >
            Importar Arquivo
          </button>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Limpar Armazenamento Local */}
        <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#FFB800]/15 border border-[#FFB800]/30 flex items-center justify-center text-[#FFB800]">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm font-bold text-[#F1F5F9] ">
                Cache e Dados Locais
              </span>
              <span className="text-xs text-[#94A3B8]">
                Limpa armazenamento temporário e offline deste navegador.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowClearLocalModal(true)}
            className="w-full py-2 px-3 bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.06] text-[#FFB800] font-mono text-xs uppercase font-bold tracking-wider rounded-lg transition-colors"
          >
            Limpar Cache Local
          </button>
        </Card>

        {/* Excluir Conta e Dados */}
        <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#FF6B4A]/15 border border-[#FF6B4A]/30 flex items-center justify-center text-[#FF6B4A]">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm font-bold text-[#FF6B4A] ">
                Excluir Todos os Dados
              </span>
              <span className="text-xs text-[#94A3B8]">
                Elimina permanentemente todo o histórico do atleta.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowDeleteAccountModal(true)}
            className="w-full py-2 px-3 bg-[#FF6B4A]/10 hover:bg-[#FF6B4A]/20 border border-[#FF6B4A]/30 text-[#FF6B4A] font-mono text-xs uppercase font-bold tracking-wider rounded-lg transition-colors"
          >
            Excluir Conta
          </button>
        </Card>
      </div>

      {showExportModal && <ExportDataModal onClose={() => setShowExportModal(false)} />}
      {showImportModal && <ImportBackupModal onClose={() => setShowImportModal(false)} />}
      {showClearLocalModal && <DeleteLocalDataModal onClose={() => setShowClearLocalModal(false)} />}
      {showDeleteAccountModal && <DeleteAccountModal onClose={() => setShowDeleteAccountModal(false)} />}
    </div>
  );
};
