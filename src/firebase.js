import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: "AIzaSyAvaBwjIrtnrjKMVw9m5sEVKtJTrJhiCl4",
  authDomain: "aedirect-30bb1.firebaseapp.com",
  projectId: "aedirect-30bb1",
  storageBucket: "aedirect-30bb1.firebasestorage.app",
  messagingSenderId: "923081718210",
  appId: "1:923081718210:web:630678a985eee84a65fe5b",
  measurementId: "G-9HK957F829"
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const googleProvider = new GoogleAuthProvider()

// Add scopes for Google provider
googleProvider.setCustomParameters({
  prompt: 'select_account'
})

export default app
