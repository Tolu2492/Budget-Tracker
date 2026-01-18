import express from 'express';
const router = express.Router();
//get current user info
router.get('/', (req, res) => res.json({user: req.user}));
export default router;
