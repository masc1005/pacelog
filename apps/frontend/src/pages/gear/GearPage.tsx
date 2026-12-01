import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gearApi } from '../../services/gear.api';
import {
  type Gear,
  type GearCategory,
  GEAR_CATEGORIES,
} from '@pacelog/shared';
import { Button } from '../../components/ui/Button';
import { GearCard } from '../../components/gear/GearCard';
import { Wrench, Plus, ChevronLeft } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { GEAR_VISUAL_META } from '../../components/gear/gearMeta';

export const GearPage: React.FC = () => {
  const navigate = useNavigate();
  const [gearList, setGearList] = useState<Gear[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<GearCategory | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadGear();
  }, []);

  const loadGear = async () => {
    try {
      const data = await gearApi.getGear(true);
      setGearList(data);
    } catch (error) {
      console.error('Failed to load gear', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filtered = selectedCategory === 'all'
    ? gearList
    : gearList.filter((g) => g.category === selectedCategory);

  const activeGear = filtered.filter((g) => g.status === 'active');
  const retiredGear = filtered.filter((g) => g.status === 'retired');

  const handleAddNew = () => {
    const query = selectedCategory !== 'all' ? `?category=${selectedCategory}` : '';
    navigate(`/gear/new${query}`);
  };

  return (
    <div className="flex flex-col gap-6 font-sans max-w-2xl mx-auto w-full pb-10">
      <div className="flex items-center gap-3">
        <Button variant="secondary" onClick={() => navigate('/')} className="px-2 shrink-0" aria-label="Voltar">
          <ChevronLeft className="w-5 h-5 text-[#94A3B8]" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-sans text-xl font-bold text-[#F1F5F9] flex items-center gap-2 truncate">
            <Wrench className="w-5 h-5 text-[#C8FF47] shrink-0" />
            <span className="truncate">Equipamentos</span>
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5 truncate">Tênis, luvas, kimonos e bikes</p>
        </div>
        <Button
          variant="tactile"
          size="sm"
          onClick={handleAddNew}
          className="shrink-0"
          leftIcon={<Plus className="w-4 h-4" />}
        >
          Novo
        </Button>
      </div>

      {/* Filtro por Categoria */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-full font-mono text-xs uppercase tracking-wider transition-all text-nowrap ${
            selectedCategory === 'all'
              ? 'bg-[#C8FF47] text-[#070B11] font-bold'
              : 'bg-[#0E1520] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.06]'
          }`}
        >
          Todos ({gearList.length})
        </button>
        {GEAR_CATEGORIES.map((cat) => {
          const meta = GEAR_VISUAL_META[cat];
          const count = gearList.filter((g) => g.category === cat).length;
          const isSelected = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-full font-mono text-xs uppercase tracking-wider transition-all text-nowrap flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-[#C8FF47] text-[#070B11] font-bold'
                  : 'bg-[#0E1520] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.06]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              {meta.label} ({count})
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-4 animate-pulse">
          <Card className="h-32 bg-[#0E1520] border-white/[0.06]" />
          <Card className="h-32 bg-[#0E1520] border-white/[0.06]" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-[#0E1520] border border-white/[0.06] border-dashed rounded-lg text-center px-4">
          <Wrench className="w-12 h-12 text-[#1C2738] mb-4" />
          <h2 className="font-sans text-lg text-[#CBD5E1] mb-2">
            Nenhum equipamento {selectedCategory !== 'all' ? 'nesta categoria' : 'cadastrado'}
          </h2>
          <p className="font-mono text-xs text-[#94A3B8] mb-6 max-w-xs">
            Acompanhe o desgaste de tênis, rounds de luvas, sessões de kimono e km de componentes de bicicleta.
          </p>
          <Button variant="tactile" onClick={handleAddNew} leftIcon={<Plus className="w-4 h-4" />}>
            Cadastrar Equipamento
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {activeGear.length > 0 && (
            <div className="flex flex-col gap-4">
              <h2 className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest border-b border-white/[0.06] pb-2">
                Equipamentos Ativos ({activeGear.length})
              </h2>
              <div className="grid grid-cols-1 gap-4">
                {activeGear.map((item) => (
                  <GearCard
                    key={item.id}
                    gear={item}
                    onClick={() => navigate(`/gear/${item.id}`)}
                    onEdit={() => navigate(`/gear/${item.id}/edit`)}
                  />
                ))}
              </div>
            </div>
          )}

          {retiredGear.length > 0 && (
            <div className="flex flex-col gap-4 opacity-70">
              <h2 className="font-mono text-xs text-[#94A3B8] uppercase tracking-widest border-b border-white/[0.06] pb-2">
                Aposentados ({retiredGear.length})
              </h2>
              <div className="grid grid-cols-1 gap-4">
                {retiredGear.map((item) => (
                  <GearCard
                    key={item.id}
                    gear={item}
                    onClick={() => navigate(`/gear/${item.id}`)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/** Alias legado */
export const ShoesPage = GearPage;
