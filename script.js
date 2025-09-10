import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, setDoc, deleteDoc, onSnapshot, collection, query, addDoc, getDoc, updateDoc, getDocs } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { setLogLevel } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

setLogLevel('debug');

const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

let db;
let auth;
let userId;

const form = document.getElementById('stock-form');
const itemNameInput = document.getElementById('item-name');
const itemQuantityInput = document.getElementById('item-quantity');
const itemUnitInput = document.getElementById('item-unit');
const submitBtn = document.getElementById('submit-btn');
const stockTableBody = document.getElementById('stock-table-body');
const statusMessage = document.getElementById('status-message');
const noItemsMessage = document.getElementById('no-items-message');
const loadingIndicator = document.getElementById('loading-indicator');
const userIdDisplay = document.getElementById('user-id');

let editingItemId = null;

function showStatusMessage(message, isError = false) {
    statusMessage.textContent = message;
    statusMessage.classList.remove('hidden', 'text-red-500', 'text-green-500');
    statusMessage.classList.add(isError ? 'text-red-500' : 'text-green-500');
    statusMessage.classList.add('block');
    setTimeout(() => {
        statusMessage.classList.add('hidden');
    }, 3000);
}

async function initializeFirebase() {
    try {
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        auth = getAuth(app);
        
        await setPersistence(auth, browserLocalPersistence);

        loadingIndicator.classList.remove('hidden');

        if (initialAuthToken) {
            await signInWithCustomToken(auth, initialAuthToken);
        } else {
            await signInAnonymously(auth);
        }

        onAuthStateChanged(auth, (user) => {
            if (user) {
                userId = user.uid;
                userIdDisplay.textContent = `ID do Usuário: ${userId}`;
                setupRealtimeListener();
            } else {
                console.error("Usuário não autenticado.");
                userIdDisplay.textContent = 'Falha na autenticação.';
                loadingIndicator.classList.add('hidden');
            }
        });

    } catch (e) {
        console.error("Erro ao inicializar o Firebase:", e);
        showStatusMessage("Erro ao conectar com o banco de dados.", true);
        loadingIndicator.classList.add('hidden');
    }
}

function setupRealtimeListener() {
    if (!db || !userId) {
        console.error("Firestore ou User ID não estão prontos.");
        return;
    }

    const stockCollectionRef = collection(db, `artifacts/${appId}/users/${userId}/estoque_restaurante`);
    
    const unsubscribe = onSnapshot(stockCollectionRef, (snapshot) => {
        stockTableBody.innerHTML = '';
        if (snapshot.empty) {
            noItemsMessage.classList.remove('hidden');
        } else {
            noItemsMessage.classList.add('hidden');
            const items = [];
            snapshot.forEach(doc => {
                items.push({ id: doc.id, ...doc.data() });
            });
            
            items.sort((a, b) => a.name.localeCompare(b.name));
            
            items.forEach(item => {
                createStockItemRow(item.id, item);
            });
        }
        loadingIndicator.classList.add('hidden');
    }, (error) => {
        console.error("Erro ao obter dados do estoque:", error);
        showStatusMessage("Erro ao carregar os itens do estoque.", true);
        loadingIndicator.classList.add('hidden');
    });
}

function createStockItemRow(id, item) {
    const row = document.createElement('tr');
    row.id = `item-${id}`;
    row.className = 'hover:bg-gray-100 transition-colors duration-200';
    
    row.innerHTML = `
        <td class="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${item.name}</td>
        <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-600">${item.quantity}</td>
        <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-600">${item.unit}</td>
        <td class="px-4 py-4 whitespace-nowrap text-sm font-medium space-x-2">
            <button class="edit-btn text-yellow-600 hover:text-yellow-900 transition-colors duration-300">Editar</button>
            <button class="delete-btn text-red-600 hover:text-red-900 transition-colors duration-300">Remover</button>
        </td>
    `;

    row.querySelector('.edit-btn').onclick = () => editStockItem(id, item);
    row.querySelector('.delete-btn').onclick = () => deleteStockItem(id);

    stockTableBody.appendChild(row);
}

async function handleFormSubmit(event) {
    event.preventDefault();

    if (!db || !userId) {
        showStatusMessage("Ainda não foi possível se conectar ao banco de dados. Tente novamente.", true);
        return;
    }

    loadingIndicator.classList.remove('hidden');

    const name = itemNameInput.value.trim();
    const quantity = parseInt(itemQuantityInput.value, 10);
    const unit = itemUnitInput.value.trim();
    const timestamp = new Date();

    if (!name || isNaN(quantity) || !unit) {
        showStatusMessage("Por favor, preencha todos os campos corretamente.", true);
        loadingIndicator.classList.add('hidden');
        return;
    }

    const itemData = {
        name,
        quantity,
        unit,
        timestamp,
        userId: userId,
    };

    try {
        const stockCollectionRef = collection(db, `artifacts/${appId}/users/${userId}/estoque_restaurante`);
        if (editingItemId) {
            const docRef = doc(stockCollectionRef, editingItemId);
            await updateDoc(docRef, itemData);
            showStatusMessage("Item atualizado com sucesso!");
            editingItemId = null;
            submitBtn.textContent = 'Adicionar Item';
        } else {
            await addDoc(stockCollectionRef, itemData);
            showStatusMessage("Item adicionado com sucesso!");
        }
        form.reset();
    } catch (e) {
        console.error("Erro ao adicionar/atualizar documento:", e);
        showStatusMessage("Erro ao salvar o item.", true);
    } finally {
        loadingIndicator.classList.add('hidden');
    }
}

function editStockItem(id, item) {
    itemNameInput.value = item.name;
    itemQuantityInput.value = item.quantity;
    itemUnitInput.value = item.unit;
    editingItemId = id;
    submitBtn.textContent = 'Salvar Alterações';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteStockItem(id) {
    const modal = document.createElement('div');
    modal.className = 'modal-container';
    modal.innerHTML = `
        <div class="modal-content">
            <h3 class="text-xl font-bold mb-4">Confirmar Remoção</h3>
            <p class="text-gray-700 mb-6">Tem certeza que deseja remover este item do estoque?</p>
            <div class="flex justify-end space-x-4">
                <button id="cancel-delete" class="modal-button cancel">Cancelar</button>
                <button id="confirm-delete" class="modal-button confirm">Remover</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('cancel-delete').addEventListener('click', () => {
        document.body.removeChild(modal);
    });

    document.getElementById('confirm-delete').addEventListener('click', async () => {
        document.body.removeChild(modal);
        loadingIndicator.classList.remove('hidden');
        try {
            const docRef = doc(db, `artifacts/${appId}/users/${userId}/estoque_restaurante`, id);
            await deleteDoc(docRef);
            showStatusMessage("Item removido com sucesso!");
        } catch (e) {
            console.error("Erro ao remover documento:", e);
            showStatusMessage("Erro ao remover o item.", true);
        } finally {
            loadingIndicator.classList.add('hidden');
        }
    });
}

form.addEventListener('submit', handleFormSubmit);

initializeFirebase();
