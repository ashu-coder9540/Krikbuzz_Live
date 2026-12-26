import { model, Schema } from 'mongoose'

const schema = new Schema({
  matchId: { type: Schema.Types.ObjectId, required: true, ref: 'Match' },
  userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  name: { type: String, required: true, maxlength: 100 },
  text: { type: String, required: true, maxlength: 300 },
  moderation: { type: String, required: true, enum: ['approved'] },
}, { timestamps: true, strict: 'throw' })

schema.index({ matchId: 1, moderation: 1, _id: -1 })
export const ChatMessage = model('ChatMessage', schema)
