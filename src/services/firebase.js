import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// Identifier for this client site within the multi-tenant Firebase database
export const CURRENT_SITE_ID = import.meta.env.VITE_SITE_ID || 'eduardo-ferrari';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

const app = isFirebaseConfigured
  ? (getApps().length > 0 ? getApp() : initializeApp(firebaseConfig))
  : null;

export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;

export function formatFirebaseError(err) {
  const code = err?.code || '';
  if (code === 'permission-denied' || /insufficient permissions/i.test(err?.message || '')) {
    return 'Permissão negada no Firestore. Verifique as Regras de Segurança no Firebase Console.';
  }
  if (code === 'unavailable') {
    return 'Não foi possível conectar ao Firebase. Verifique sua internet.';
  }
  if (code === 'unauthenticated') {
    return 'Autenticação necessária para acessar o Firebase.';
  }
  return err?.message || 'Erro desconhecido ao comunicar com o Firebase.';
}

/**
 * Fetch all CMS sections for the given site from Firestore
 */
export async function fetchSiteContentFromFirebase(siteId = CURRENT_SITE_ID, { throwOnError = false } = {}) {
  if (!db) {
    if (throwOnError) throw new Error('Firebase não configurado.');
    return null;
  }
  try {
    const sections = ['lawyers', 'areas', 'articles', 'contact'];
    const contentMap = {};

    for (const section of sections) {
      const docRef = doc(db, 'site_contents', `${siteId}_${section}`);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        contentMap[section] = docSnap.data().data;
      }
    }

    return Object.keys(contentMap).length > 0 ? contentMap : null;
  } catch (err) {
    console.warn('[Firebase] Erro ao buscar dados remotos:', err);
    if (throwOnError) throw err;
    return null;
  }
}

/**
 * Save a specific section for the site in Firestore
 */
export async function saveSiteContentToFirebase(section, data, siteId = CURRENT_SITE_ID) {
  if (!db) {
    return { ok: false, error: 'Firebase não configurado.' };
  }
  try {
    const docRef = doc(db, 'site_contents', `${siteId}_${section}`);
    await setDoc(
      docRef,
      {
        site_id: siteId,
        section,
        data,
        updated_at: new Date().toISOString()
      },
      { merge: true }
    );
    return { ok: true };
  } catch (err) {
    console.error(`[Firebase] Erro ao salvar secao ${section}:`, err);
    return { ok: false, error: formatFirebaseError(err), code: err?.code };
  }
}

/**
 * Upload an image file to Firebase Storage (sites/<site_id>/<filename>)
 */
export async function uploadSiteMediaFirebase(file, customName = null, siteId = CURRENT_SITE_ID) {
  if (!storage) throw new Error('Firebase Storage não configurado');

  const fileExt = file.name ? file.name.split('.').pop() : 'png';
  const cleanBaseName = customName
    ? customName.toLowerCase().replace(/[^a-z0-9]/g, '-')
    : `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

  const filePath = `sites/${siteId}/${cleanBaseName}.${fileExt}`;
  const storageRef = ref(storage, filePath);

  const snapshot = await uploadBytes(storageRef, file, {
    contentType: file.type || 'image/png'
  });

  const downloadUrl = await getDownloadURL(snapshot.ref);
  return downloadUrl;
}
