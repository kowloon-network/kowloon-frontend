// GroupPageContext -- set by GroupPage so post cards inside it know which
// group they're in: PostMeta skips the "in <Group>" label there, and the
// post menu offers Pin/Unpin to the group's owner, admins and moderators.
import { createContext, useContext } from 'react'

export const GroupPageContext = createContext(null)
export const useGroupPage = () => useContext(GroupPageContext)
