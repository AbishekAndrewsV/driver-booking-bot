import { Router } from 'express';
import { listUsers, addUser, editUser, removeUser, listCustomerUsers, addCustomer, editCustomer, removeCustomer } from '../controllers/usersController.js';

const router = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/',                  wrap(listUsers));
router.post('/',                 wrap(addUser));
router.put('/:id',               wrap(editUser));
router.delete('/:id',            wrap(removeUser));

router.get('/customers',         wrap(listCustomerUsers));
router.post('/customers',        wrap(addCustomer));
router.put('/customers/:id',     wrap(editCustomer));
router.delete('/customers/:id',  wrap(removeCustomer));

export default router;
