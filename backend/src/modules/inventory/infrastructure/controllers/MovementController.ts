import { Request, Response } from 'express';

export class MovementController {
  async list(req: Request, res: Response) { res.json([]); }
  async create(req: Request, res: Response) { res.status(201).json({}); }
}
