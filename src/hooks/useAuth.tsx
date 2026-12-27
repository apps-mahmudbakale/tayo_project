import {  createContext, useCallback, useContext, useEffect, useState  } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { clearOfflineStore } from '@/lib/offlineStore';
import type { Building, UserProfile } from '@/types/domain';

interface AuthContextValue {
  ready: boolean;
  profile: UserProfile | null;
  buildings: Building[];
  selectedBuilding: Building | null;
  deviceId: string | null;
  isFallbackDevice: boolean;
  isEditingForm: boolean;
  setIsEditingForm: (v: boolean) => void;
  selectBuilding: (buildingId: string) => void;
  signInWithPin: (params: {
    username: string;
    pin: string;
    deviceCode: string;
    badgeCode?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BUILDING_STORAGE_KEY = 'carehub_selected_building';
const DEVICE_STORAGE_KEY = 'carehub_device_meta';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [isFallbackDevice, setIsFallbackDevice] = useState(false);
  const [isEditingForm, setIsEditingForm] = useState(false);

  const loadUserSession = useCallback(async (uid: string) => {
    const { data: prof } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .eq('active', true)
      .maybeSingle();

    if (!prof) {
      setProfile(null);
      setBuildings([]);
      setSelectedBuilding(null);
      return;
    }
    setProfile(prof as UserProfile);

    const isOrgWide = ['hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'].includes(prof.role_id);
    let bList: Building[] = [];
    if (isOrgWide) {
      const { data } = await supabase
        .from('buildings')
        .select('*')
        .eq('organisation_id', prof.organisation_id)
        .eq('active', true)
        .order('name');
      bList = (data as Building[]) || [];
    } else {
      const { data } = await supabase
        .from('user_buildings')
        .select('buildings(*)')
        .eq('user_id', uid);
      bList = ((data || []).map((r: any) => r.buildings).filter(Boolean) as Building[]);
    }
    setBuildings(bList);

    const savedId = sessionStorage.getItem(BUILDING_STORAGE_KEY);
    const matched = bList.find((b) => b.id === savedId) || (bList.length === 1 ? bList[0] : null);
    setSelectedBuilding(matched);

    const devMetaRaw = sessionStorage.getItem(DEVICE_STORAGE_KEY);
    if (devMetaRaw) {
      try {
        const meta = JSON.parse(devMetaRaw);
        setDeviceId(meta.id || null);
        setIsFallbackDevice(Boolean(meta.is_fallback));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadUserSession(session.user.id).finally(() => setReady(true));
      } else {
        setReady(true);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadUserSession(session.user.id);
      } else {
        setProfile(null);
        setBuildings([]);
        setSelectedBuilding(null);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [loadUserSession]);

  const selectBuilding = useCallback(
    (buildingId: string) => {
      const found = buildings.find((b) => b.id === buildingId) || null;
      setSelectedBuilding(found);
      if (found) sessionStorage.setItem(BUILDING_STORAGE_KEY, found.id);
    },
    [buildings],
  );

  const signInWithPin = useCallback(
    async ({
      username,
      pin,
      deviceCode,
      badgeCode,
    }: {
      username: string;
      pin: string;
      deviceCode: string;
      badgeCode?: string;
    }) => {
      const isPhone = window.innerWidth < 768;
      const cleanUser = username.trim();
      const cleanPin = pin.trim();
      const cleanDevice = deviceCode.trim();

      const { data, error } = await supabase.functions.invoke('auth-login', {
        body: { username: cleanUser, pin: cleanPin, badgeCode, deviceCode: cleanDevice, isPhone },
      });

      const isEdgeUnavailable =
        error &&
        (error.name === 'FunctionsFetchError' ||
          String(error.message || '').includes('Failed to send a request to the Edge Function'));

      if (!isEdgeUnavailable && (error || data?.error)) {
        throw new Error(data?.error?.message || error?.message || 'Sign in failed.');
      }

      if (isEdgeUnavailable) {
        if (badgeCode && (!cleanUser || !cleanPin)) {
          throw new Error(
            'Badge scan requires the auth-login Edge Function to be deployed. Please switch to Username & PIN (e.g. staff1 / 1111).',
          );
        }
        if (!cleanUser || !cleanPin) {
          throw new Error('Username and PIN are required.');
        }
        const email = `${cleanUser}@carehub.internal`;
        const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
          email,
          password: cleanPin,
        });
        if (authErr || !authData.user) {
          throw new Error('Username, PIN or badge not recognised.');
        }

        const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .eq('active', true)
          .maybeSingle();

        if (!prof) {
          await supabase.auth.signOut();
          throw new Error('Staff profile not found or inactive.');
        }
        if (prof.locked_until && new Date(prof.locked_until) > new Date()) {
          await supabase.auth.signOut();
          throw new Error('This account is locked for 15 minutes. Ask your manager to unlock it.');
        }
        if (
          isPhone &&
          !['manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'].includes(prof.role_id)
        ) {
          await supabase.auth.signOut();
          throw new Error('Care staff must sign in on a registered building tablet.');
        }

        const { data: device } = await supabase
          .from('devices')
          .select('id, building_id, kind, active')
          .eq('device_code', cleanDevice)
          .eq('active', true)
          .maybeSingle();

        if (!device) {
          await supabase.auth.signOut();
          throw new Error(
            'This tablet is not registered to a building. Ask your manager to register it.',
          );
        }

        const devMeta = { id: device.id, building_id: device.building_id, is_fallback: device.kind === 'fallback_personal' };
        sessionStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify(devMeta));
        setDeviceId(devMeta.id);
        setIsFallbackDevice(devMeta.is_fallback);
        await loadUserSession(authData.user.id);
        return;
      }

      // Sign in to Supabase Auth using the verified staff email/password
      const email = `${data.profile.username}@carehub.internal`;
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email,
        password: cleanPin || badgeCode || '',
      });
      if (authErr) {
        throw new Error('Authentication session could not be established.');
      }

      if (data.device) {
        sessionStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify(data.device));
        setDeviceId(data.device.id);
        setIsFallbackDevice(Boolean(data.device.is_fallback));
      }
      await loadUserSession(data.profile.id);
    },
    [loadUserSession],
  );

  const signOut = useCallback(async () => {
    if (isFallbackDevice) {
      await clearOfflineStore().catch(() => {});
    }
    sessionStorage.removeItem(BUILDING_STORAGE_KEY);
    sessionStorage.removeItem(DEVICE_STORAGE_KEY);
    await supabase.auth.signOut();
    setProfile(null);
    setSelectedBuilding(null);
  }, [isFallbackDevice]);

  return (
    <AuthContext.Provider
      value={{
        ready,
        profile,
        buildings,
        selectedBuilding,
        deviceId,
        isFallbackDevice,
        isEditingForm,
        setIsEditingForm,
        selectBuilding,
        signInWithPin,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
