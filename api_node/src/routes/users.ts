import type { FastifyInstance } from 'fastify'
import {
  searchUsersController,
  listUsersController,
  updateUserRoleController,
} from '../controllers/users.controller.js'

export async function usersRoutes(app: FastifyInstance): Promise<void> {
  app.get('/users/search', searchUsersController)
  app.get('/users', listUsersController)
  app.patch('/users/:id/role', updateUserRoleController)
}
