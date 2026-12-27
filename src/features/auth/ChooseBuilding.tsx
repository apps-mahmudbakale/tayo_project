import {  useMemo, useState  } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Search } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card } from '@/components/ui/primitives';

export function ChooseBuilding() {
  const { buildings, selectedBuilding, selectBuilding } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [chosenId, setChosenId] = useState(selectedBuilding?.id || '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? buildings.filter(
          (b) => b.name.toLowerCase().includes(q) || (b.address || '').toLowerCase().includes(q),
        )
      : buildings;
  }, [buildings, search]);

  function handleContinue() {
    if (!chosenId) return;
    selectBuilding(chosenId);
    navigate('/home', { replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-lg p-6">
        <div className="mb-4 flex items-center gap-3">
          <Building2 className="h-7 w-7 text-teal-700" />
          <div>
            <h1 className="text-xl font-bold text-slate-900">Choose your building for today</h1>
            <p className="text-sm text-slate-600">Select the care home location you are working in.</p>
          </div>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search building name or street…"
            className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-3 text-base"
          />
        </div>

        <div className="max-h-72 space-y-2 overflow-y-auto">
          {filtered.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setChosenId(b.id)}
              className={`flex min-h-[56px] w-full flex-col items-start justify-center rounded-xl border-2 px-4 py-2 text-left transition-colors ${
                chosenId === b.id
                  ? 'border-teal-700 bg-teal-50 text-teal-950'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <span className="font-semibold">{b.name}</span>
              {b.address && <span className="text-xs text-slate-600">{b.address}</span>}
            </button>
          ))}
        </div>

        <Button
          onClick={handleContinue}
          disabled={!chosenId}
          size="lg"
          className="mt-6 w-full"
        >
          Continue
        </Button>
      </Card>
    </div>
  );
}
