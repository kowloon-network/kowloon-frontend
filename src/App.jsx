import { Provider } from 'react-redux'
import { RouterProvider } from 'react-router-dom'
import { store } from './app/store'
import router from './app/router'
import AuthSync from './app/AuthSync'
import LanguageSync from './app/LanguageSync'
import DocumentTitle from './app/DocumentTitle'
import ToastStack from './components/ui/ToastStack'
import { TypographyProvider } from './lib/TypographyProvider'

export default function App() {
  return (
    <Provider store={store}>
      <AuthSync />
      <LanguageSync />
      <DocumentTitle />
      <TypographyProvider>
        <RouterProvider router={router} />
      </TypographyProvider>
      <ToastStack />
    </Provider>
  )
}
