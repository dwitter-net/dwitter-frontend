import React, { useState, useContext } from 'react';
import { topBarMaxWidth, Context } from './Context';
import { Dropdown, DropdownToggle, DropdownMenu } from 'reactstrap';
import { Link, useLocation, NavLink } from 'react-router-dom';
import { UserAvatar } from './UserView';
import { storage } from './storage';
import { disablePush } from './push';
import { NotificationBell } from './NotificationBell';

export const Header: React.FC<{}> = (props) => {
  const [isUserMenuDropdownOpen, setIsUserMenuDropdownOpen] = useState(false);
  const [isMobileNavMenuOpen, setIsMobileNavMenuOpen] = useState(false);
  const [subItemMenuOpenMap, setSubItemMenuOpenMap] = useState<{
    [key: string]: boolean | undefined;
  }>({});

  const [context] = useContext(Context);

  const menu = [
    {
      name: 'hot',
      to: '/',
      width: 48,
    },
    {
      name: 'new',
      to: '/new',
      width: 48,
    },
    {
      name: 'top',
      width: 48,
      subitems: [
        {
          name: 'week',
          to: '/top/week',
        },
        {
          name: 'month',
          to: '/top/month',
        },
        {
          name: 'year',
          to: '/top/year',
        },
        {
          name: 'all',
          to: '/top/all',
        },
      ],
    },
    {
      name: 'random',
      to: '/random',
      width: 80,
    },
    {
      name: 'search',
      to: '/search',
      width: 80,
    },
    {
      name: 'about',
      to: '/about',
      width: 80,
    },
  ];

  const location = useLocation();

  // If a subitem is selected, this will point to the parent
  // i.e. for /top/year this will contain the whole top object
  const menuSelectedItem = menu.find(
    (item) =>
      item.to === location.pathname ||
      (item.subitems &&
        item.subitems.find((subitem) => subitem.to === location.pathname))
  );

  // And this one will contain "year"
  const menuSelectedSubitem = menuSelectedItem?.subitems?.find(
    (subitem) => subitem.to === location.pathname
  );

  const menuDefaultItem = { name: 'menu', to: '/' };

  const collapsedMenuTo =
    (menuSelectedSubitem && menuSelectedSubitem.to) || // We're in a subitem (i.e. /top/week)
    (menuSelectedItem?.to && menuSelectedItem.to) || // We're on a top level page (i.e. /new)
    menuDefaultItem.to; // default

  const collapsedMenuText =
    (menuSelectedSubitem &&
      menuSelectedItem &&
      menuSelectedItem.name + ' | ' + menuSelectedSubitem.name) || // We're in a subitem (i.e. /top/week)
    (menuSelectedItem && menuSelectedItem.name) || // We're on a top level page (i.e. /new)
    menuDefaultItem.name; // default

  return (
    <header>
      <div
        style={{
          maxWidth: topBarMaxWidth,
          paddingLeft: 16,
          paddingRight: 16,
          display: 'flex',
          alignItems: 'center',
          flex: 1,
          textAlign: 'center',
          whiteSpace: 'nowrap',
          minWidth: 0,
          width: '100%',
        }}
      >
        <div style={{ marginRight: 32 }}>
          <a href="/" className="no-link-styling d-flex align-items-center">
            <div className="d-flex mr-3">
              {[4, 4, 0].map((marginRight, i) => (
                <div
                  key={i}
                  style={{
                    width: 6,
                    height: 23,
                    marginRight,
                    background: 'black',
                    borderRadius: 1,
                  }}
                />
              ))}
            </div>
            Dwitter.net
          </a>
        </div>
        <div className="d-flex d-sm-none">
          <Dropdown
            isOpen={isMobileNavMenuOpen}
            toggle={() => setIsMobileNavMenuOpen(!isMobileNavMenuOpen)}
          >
            <DropdownToggle caret={true}>
              {menuSelectedItem && (
                <NavLink
                  to={collapsedMenuTo}
                  exact={true}
                  style={{
                    pointerEvents: 'none',
                    display: 'inline-block',
                    marginRight: 8,
                  }}
                  activeStyle={{
                    fontWeight: 'bold',
                  }}
                >
                  {collapsedMenuText}
                </NavLink>
              )}
            </DropdownToggle>
            <DropdownMenu>
              {menu.map((item, itemKey) =>
                item.to ? (
                  <Link
                    key={itemKey}
                    className="dropdown-item"
                    to={item.to}
                    onClick={() => setIsMobileNavMenuOpen(false)}
                    style={{
                      fontWeight:
                        item.to === location.pathname ? 'bold' : 'normal',
                    }}
                  >
                    {item.name}
                  </Link>
                ) : (
                  item.subitems?.map((subitem, subitemKey) => (
                    <Link
                      key={subitemKey}
                      className="dropdown-item"
                      to={subitem.to}
                      onClick={() => setIsMobileNavMenuOpen(false)}
                      style={{
                        fontWeight:
                          subitem.to === location.pathname ? 'bold' : 'normal',
                      }}
                    >
                      {item.name} | {subitem.name}
                    </Link>
                  ))
                )
              )}
            </DropdownMenu>
          </Dropdown>
        </div>
        <div className="d-none d-sm-flex align-items-center">
          {menu.map((item, itemKey) =>
            !item.subitems ? (
              <NavLink
                key={item.name}
                to={item.to}
                exact={true}
                style={{ width: item.width }}
                activeStyle={{ fontWeight: 'bold' }}
              >
                {item.name}
              </NavLink>
            ) : (
              <div key={itemKey}>
                <Dropdown
                  isOpen={subItemMenuOpenMap[item.name]}
                  toggle={() =>
                    setSubItemMenuOpenMap((previous) => ({
                      ...previous,
                      [item.name]: !previous[item.name],
                    }))
                  }
                >
                  <DropdownToggle caret>
                    <NavLink
                      key={item.name}
                      to={
                        ['week', 'month', 'year', 'all']
                          .filter(
                            (period) => location.pathname === '/top/' + period
                          )
                          .join('') || '/top'
                      }
                      exact={true}
                      style={{ width: item.width }}
                      activeStyle={{ fontWeight: 'bold' }}
                      onClick={(e) => item.subitems && e.preventDefault()}
                    >
                      {item.name}
                      {['week', 'month', 'year', 'all']
                        .filter(
                          (period) => location.pathname === '/top/' + period
                        )
                        .map((period) => ' | ' + period)}
                    </NavLink>
                  </DropdownToggle>
                  <DropdownMenu>
                    {item.subitems?.map((item) => (
                      <NavLink
                        className="dropdown-item"
                        key={item.name}
                        to={item.to}
                        exact={true}
                        activeStyle={{ fontWeight: 'bold' }}
                        onClick={() => setSubItemMenuOpenMap({})}
                      >
                        {item.name}
                      </NavLink>
                    ))}
                  </DropdownMenu>
                </Dropdown>
              </div>
            )
          )}
        </div>
        <div style={{ flex: 1 }} />
        <div className="create-new-dweet">
          <NavLink
            to="/create"
            className="btn btn-primary d-flex align-items-center justify-content-center"
          >
            <span className="plus-icon"></span>
            <span className="create-new-dweet-label">
              New <span className="create-dweet-label">dweet</span>
            </span>
          </NavLink>
        </div>
        {context.user && <NotificationBell />}
        {context.user ? (
          <Dropdown
            isOpen={isUserMenuDropdownOpen}
            toggle={() => setIsUserMenuDropdownOpen(!isUserMenuDropdownOpen)}
            style={{ marginRight: -16, minWidth: 0 }}
            className="settings-dropdown"
          >
            <DropdownToggle
              aria-label={'Menu for u/' + context.user.username}
              title={'u/' + context.user.username}
              style={{
                paddingLeft: 8,
                paddingRight: 16,
                width: '100%',
              }}
            >
              <UserAvatar user={context.user} />
            </DropdownToggle>
            <DropdownMenu className="right">
              <div className="user-menu-name">
                <span style={{ opacity: 0.5 }}>u/</span>
                {context.user.username}
              </div>
              <Link
                className="dropdown-item"
                to={'/u/' + context.user.username + '/top'}
                onClick={() => {
                  setIsUserMenuDropdownOpen(false);
                }}
              >
                My dweets
              </Link>
              <Link
                className="dropdown-item"
                to={'/u/' + context.user.username + '/awesome'}
                onClick={() => {
                  setIsUserMenuDropdownOpen(false);
                }}
              >
                Awesomed dweets
              </Link>
              <Link
                className="dropdown-item"
                to={'/u/' + context.user.username + '/settings'}
                onClick={() => {
                  setIsUserMenuDropdownOpen(false);
                }}
              >
                Settings
              </Link>
              <div
                style={{
                  height: 1,
                  background: context.theme.secondaryBorderColor,
                  marginTop: 8,
                  marginBottom: 8,
                }}
              />
              <Link
                className="dropdown-item"
                to={'/'}
                onClick={async (e) => {
                  e.preventDefault();
                  // Push notifications of this browser are for this account.
                  // Stop them while still logged in, but do not wait long.
                  await Promise.race([
                    disablePush().catch(() => {}),
                    new Promise((resolve) => setTimeout(resolve, 2000)),
                  ]);
                  storage.removeItem('token');
                  storage.removeItem('user');
                  // Do not log in again from a Django session cookie
                  storage.setItem('sessionHandoverDone', '1');
                  window.location.href = '/';
                }}
              >
                Log out
              </Link>
            </DropdownMenu>
          </Dropdown>
        ) : (
          <NavLink to="/accounts/login" exact={true} style={{ marginLeft: 15 }}>
            Log in
          </NavLink>
        )}
      </div>
    </header>
  );
};
